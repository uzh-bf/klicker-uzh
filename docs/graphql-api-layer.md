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

> A move from GraphQL to tRPC is proposed in PR #5132, which has been open without changes since July 2026. GraphQL is the only API surface.

**The pattern to copy exactly: resolvers are one-liners; authorization is three explicit, named layers.** Protected single-object fields in `packages/graphql/src/schema/` compose the same three pieces — declare the role with `t.withAuth(...)`, check object-level permission with `withPermission(...)`, and let the service do the work. The exceptions are [batch mutations](#batch-mutations) and [objects without sharing](#objects-without-sharing). Deviating from these shapes (inline logic in resolvers, unbounded service checks) is the number-one review flag.

## Three-layer authorization

1. **Role/scope gate — `t.withAuth(scopeObject)`.** Scope objects are defined once near the top of `packages/graphql/src/schema/mutation.ts` (and mirrored in `query.ts`): `asUser`, `asUserFullAccess`, `asUserSessionExec`, `asUserOwner`, `asParticipant`, `asTemporaryParticipant`, `asAdmin`. Their semantics come from `packages/graphql/src/builder.ts` auth scopes: `authenticated` (logged in, not OTP), `role` (USER also passes for ADMIN; PARTICIPANT is exact), `scope` (a ladder — `ACCOUNT_OWNER > FULL_ACCESS > SESSION_EXEC > READ_ONLY`, a login with a higher scope passes lower requirements), `catalyst`. `defaultStrategy: 'all'`; failure throws `GraphQLError('Unauthorized')`. Use the `catalyst` scope only for features that need the paid tier.
2. **Object-level permission — `withPermission(argsToCheck, PermissionLevel, resolver)`** (`packages/graphql/src/services/sharing.ts:withPermission`). Maps resolver args to a `PermissionCheck` (one of `courseId | liveQuizId | practiceQuizId | microLearningId | groupActivityId | elementId | answerCollectionId | catalogCollectionId`) and a required `PermissionLevel`. **On failure it returns `null` instead of throwing** — clients see a null field, not an error.
3. **Derived-permission lookup — `checkAccess`** (same file): resolves ownership and sharing grants (`DerivedPermission`) for the target object.

### Objects without sharing

Knowledge bases and chatbots cannot be shared, so `PermissionCheck` has no key for them. Every service call resolves them through `ownerId: ctx.user.sub`. Do not add a fake permission mapping.

### Feature entitlements

A flag check is an extra condition in the service, after authorization and before any data is read. It never replaces a layer. Use `requireFeatureFlagAccess` or `isFeatureFlagEnabled` (`packages/graphql/src/lib/featureFlags.ts`) and, for lecturer AI features, `assertManageAiEnabled`. See [Feature flags](./feature-flags.md).

Examples: `controlCourse` and `getLiveQuizSummary` in `query.ts`, `requestCourseDeletion` in `mutation.ts`.

## Layering contract

- `schema/*.ts` — Pothos object types + root `query.ts`/`mutation.ts`/`subscription.ts`. Resolvers delegate immediately: `resolve: (_, args, ctx) => CourseService.duplicateCourse(args, ctx)`.
- `services/*.ts` — all business logic, Prisma access, Redis, pubSub publishes. Import style: `import * as XService from '../services/x.js'`.
- Context (`packages/graphql/src/lib/context.ts`): `Context` has optional `user`; `t.withAuth` narrows to `ContextWithUser` (`user.sub`, `role`, `scope`, catalyst flags) — services take `ctx` and rely on that narrowing.

## Validation and errors

- Arg validation via the Pothos **Zod plugin** — pass `validate:` on args (email/regex/length examples in `mutation.ts`); issues are joined into a `GraphQLError` by the shaper in `builder.ts`.
- Service-level errors: prefer `GraphQLError` with `extensions.code` (e.g. `LIVE_QUIZ_PIN_INVALID`, `FORBIDDEN` in `services/liveQuizzes.ts`). Plain `throw new Error` exists in older code — don't add more.

## Client operations and codegen

Hand-written ops live in `packages/graphql/src/graphql/ops/*.graphql`, one per file, prefix = kind: `Q` query, `M` mutation, `S` subscription, `F` fragment (e.g. `QGetRunningLiveQuiz`, `MUpvoteFeedback`, `SFeedbackCreated`, `FActivityInfoData`).

The ritual after ANY change to ops or schema:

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

Field filters over the shared pubSub: `schema/subscription.ts:feedbackCreated` pipes `ctx.pubSub.subscribe('feedbackCreated')` through a `liveQuizId` filter; the publishing side is a service (`services/feedbacks.ts`). Frontends consume via `subscribeToMore` with the generated `S*Document`.

## Worked feature traces

Read-only feature end-to-end: commit `ff61d9bc7` (#4951) — new object type, two query fields, service function, ops + codegen, manage page, i18n. Schema-change + mutation + heavy vitest variant: `38c92d035` (#4958). Step-by-step walkthrough: [Developing a Feature](./developing-a-feature.md).
