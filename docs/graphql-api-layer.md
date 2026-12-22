---
type: API Layer
title: GraphQL API Layer
description: Pothos code-first schema, the three-layer authorization pattern, service contract, operation naming, and the codegen ritual.
timestamp: '2026-12-22'
tags:
  - backend
  - graphql
---

# GraphQL API Layer

**Resolvers are one line, and authorization has three named layers.** A protected field for a single object declares the role with `t.withAuth(...)`, checks the object with `withPermission(...)`, and delegates to a service. The exceptions are [batch mutations](#batch-mutations) and [objects without sharing](#objects-without-sharing). Logic in a resolver, or a permission check hidden in a service, is the most common review finding.

GraphQL is the only API. A move to tRPC is proposed in PR #5132, which has been open without changes since July 2026.

## Key points

- Never add logic to a resolver. Put it in a service.
- A denied object permission returns `null`. A denied role throws `Unauthorized`.
- Run `pnpm --filter @klicker-uzh/graphql generate` after every change to an operation or the schema.
- Do not change an operation that a deployed frontend uses. Add a new one, because open browsers still send the old hash.
- Knowledge bases and chatbots have no sharing. Their services check the owner directly.
- Batch mutations check each object in the service and report one outcome per object.

## Three-layer authorization

1. **Role and scope: `t.withAuth(scopeObject)`.** The scope objects are defined at the top of `packages/graphql/src/schema/mutation.ts` and repeated in `query.ts`: `asUser`, `asUserFullAccess`, `asUserSessionExec`, `asUserOwner`, `asParticipant`, `asTemporaryParticipant` and `asAdmin`. Failure throws `GraphQLError('Unauthorized')`. Their meaning is set in `packages/graphql/src/builder.ts`, and all conditions must hold:
   - `authenticated`: signed in, and not with a one-time password session.
   - `role`: `USER` also admits `ADMIN`. `PARTICIPANT` is exact.
   - `scope`: the ladder `ACCOUNT_OWNER > FULL_ACCESS > SESSION_EXEC > READ_ONLY`. A higher login scope passes a lower requirement.
   - `catalyst`: only for features of the paid tier.
   - `aiBeta`: the live `ai-beta` rollout ([Feature flags](./feature-flags.md)). `asChatbotAuthor` in `schema/authScopes.ts` uses it.
2. **Object permission: `withPermission(argsToCheck, PermissionLevel, resolver)`** (`packages/graphql/src/services/sharing.ts`). It maps the arguments to exactly one of `courseId`, `liveQuizId`, `practiceQuizId`, `microLearningId`, `groupActivityId`, `elementId`, `answerCollectionId` or `catalogCollectionId`. **On failure it returns `null` and throws nothing**, so the client sees an empty field.
3. **Ownership and sharing: `checkAccess`** (same file) looks up the owner and the sharing grants (`DerivedPermission`).

### Objects without sharing

Knowledge bases and chatbots cannot be shared, so `PermissionCheck` has no key for them. Every service call resolves them through `ownerId: ctx.user.sub`. Do not add a fake permission mapping.

### Feature entitlements

A flag check is an extra condition in the service, after authorization and before any data is read. It never replaces a layer. Use `requireFeatureFlagAccess` or `isFeatureFlagEnabled` (`packages/graphql/src/lib/featureFlags.ts`) and, for lecturer AI features, `assertManageAiEnabled`. See [Feature flags](./feature-flags.md).

Examples: `controlCourse` and `getLiveQuizSummary` in `query.ts`, `requestCourseDeletion` in `mutation.ts`.

## Layering contract

- `schema/*.ts` holds the Pothos types and root fields. Resolvers delegate at once: `resolve: (_, args, ctx) => CourseService.duplicateCourse(args, ctx)`.
- `services/*.ts` holds all business logic, database and Redis access, and publishing of events. Import it as `import * as XService from '../services/x.js'`.
- `Context` (`packages/graphql/src/lib/context.ts`) has an optional `user`. `t.withAuth` narrows it to `ContextWithUser`, and services rely on that type.

## Validation and errors

- Validate arguments with `validate:` (Pothos Zod plugin). `builder.ts` joins the issues into one `GraphQLError`.
- In services, throw a `GraphQLError` with `extensions.code`, such as `LIVE_QUIZ_PIN_INVALID`. Older code still throws a plain `Error`; do not add more.

## Client operations and codegen

Write operations by hand in `packages/graphql/src/graphql/ops/*.graphql`, one per file. The first letter names the kind: `QGetRunningLiveQuiz` (query), `MUpvoteFeedback` (mutation), `SFeedbackCreated` (subscription), `FActivityInfoData` (fragment).

After every change to an operation or the schema, run:

```bash
pnpm --filter @klicker-uzh/graphql generate
```

Commit the operation files and the generated `src/public/schema.graphql`. `src/ops.ts` and the persisted-query maps are ignored build outputs. Frontends import typed documents from `@klicker-uzh/graphql/dist/ops`.

A missing generation step fails in two ways: type errors for missing documents, or a rejected request at runtime. Outside development and test, the backend executes only operations it knows by hash.

**Do not change an operation that a deployed frontend uses.** Browsers that are already open still send the old hash. Add a new operation for new fields or variables and keep the old document.

**Lists:** `userElements` and `userActivities` return everything when `numEntries` and `offset` are missing. The "All" option in Manage relies on that. Cursor connections such as `getKbResources` have a page limit of 50 and bind the cursor to owner and filters.

## Batch mutations

A batch field cannot use `withPermission`, which checks one object. Gate it with `t.withAuth`, check each object in the service, and return one outcome per object.

`shareElementsBatch` is the reference. Each Element has its own transaction, so a batch can succeed partially, and the UI must show every outcome. A caller without rights on any of the Elements gets uniform "unavailable" results that do not reveal whether the target or the Element exists. Editing and sharing in the batch dialog are two separate mutations without a common transaction.

## Chatbot response examples

Only the chatbot's owner can read or review examples; anyone else gets `null`. Approval requires that every cited index has an eligible source. `editAndApproveResponseExample` takes `expectedUpdatedAt` and rejects a stale form. Parse citations with `@klicker-uzh/util/citations`, which follows the renderer's rules.

## Subscriptions

A service publishes an event, and the subscription field filters it. In the example `feedbackCreated`, `services/feedbacks.ts` publishes and `schema/subscription.ts` filters by `liveQuizId`. Frontends use `subscribeToMore` with the generated `S*Document`.

## Examples to follow

Commit `ff61d9bc7` (#4951) adds a read-only feature: type, two query fields, service, operations, Manage page and texts. Commit `38c92d035` (#4958) adds a schema change, mutations and service tests. The steps are described in [Developing a feature](./developing-a-feature.md).
