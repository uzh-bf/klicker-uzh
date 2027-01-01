---
type: Architecture Overview
title: Architecture Overview
description: System map of apps and packages, the request path from browser to resolver, the async response pipeline, and where business logic lives.
timestamp: '2026-12-29'
tags:
  - architecture
---

# Architecture Overview

> **Migration status (2026-08-03):** GraphQL→tRPC (PR #5132) is open but unmerged — this page describes current reality until it lands, so check its status before touching the API layer. For chat, the AI-SDK route-handler layer **is** the production path after the AI SDK 7 / assistant-ui 0.15 upgrade shipped ([ADR 0003](./adr/0003-chat-framework-upgrade.md)); the Mastra `apps/chat-api` service split stays an open exploration in the draft PRs #5126 / #5129 and no longer implies holding back work on the chat platform. Staged doc/skill changes: `project/plans_future/2026-07-07-wiki-skills-migration-roadmap.md`.

**The one thing to internalize: GraphQL codegen runs before the package is built.** Outside dev/test, the backend executes only _persisted_ operations — it looks incoming hashes up in `@klicker-uzh/graphql/dist/server.json` and rejects unknown ones (`apps/backend-docker/src/app.ts:usePersistedOperations`, `allowArbitraryOperations` only under `NODE_ENV development|test`). Clients send hashes from the sibling `client.json`. Every change to a `.graphql` op or the Pothos schema must run `pnpm --filter @klicker-uzh/graphql generate` or the package build, then verify the tracked `src/public/schema.graphql` snapshot. The typed documents and persisted-query maps are ignored build outputs; they must be regenerated in every build that packages or consumes GraphQL.

## System map

Apps (dev ports in [Getting Started](./getting-started.md)):

| App                                                   | Role                                                                                |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `apps/backend-docker`                                 | Main GraphQL API (Express + Yoga)                                                   |
| `apps/frontend-manage`                                | Lecturer UI (Next.js, pages router)                                                 |
| `apps/frontend-pwa`                                   | Student PWA (Next.js, pages router)                                                 |
| `apps/frontend-control`                               | Mobile live-quiz controller (pages router)                                          |
| `apps/auth`                                           | Identity provider — Edu-ID OIDC + delegated login (Auth.js, `@auth/prisma-adapter`) |
| `apps/chat`                                           | AI chat (Next.js **app** router — the only one; own conventions)                    |
| `apps/mcp-lecturer`                                   | Internal FastMCP server (port 7081) backing the Manage lecturer assistant           |
| `apps/mcp-student`                                    | FastMCP server (port 7080) serving participant practice tools to `apps/chat`        |
| `apps/response-api`                                   | Bare-`http` ingest endpoint for student responses                                   |
| `apps/hatchet-worker-general` / `-response-processor` | Async workers (Hatchet)                                                             |
| `apps/analytics`                                      | Python analytics service (own Prisma client)                                        |
| `apps/olat-api`, `apps/lti`, `apps/office-addin`      | LMS/Office integrations                                                             |
| `apps/docs`                                           | User-facing Docusaurus site (not this wiki)                                         |

Packages: `graphql` (schema + services + ops — the heart), `prisma` (schema + migrations), `prisma-data` (seeds), `grading` (pure scoring math), `hatchet` (task definitions), `types`, `util` (JWT/cookie helpers), `i18n`, `shared-components`, `markdown`, `export`, `word-cloud`, `next-config`, `transactional` (react-email), `knowledge-graph` (FalkorDB client, graph naming, content digests), `kb-management` (lecturer knowledge-base UI).

FalkorDB is the serving projection for published knowledge graphs, not their durable record: each build writes its own named graph and the archived GraphML export is the recovery source ([ADR 0009](./adr/0009-kb-owns-two-derived-projections.md), [ADR 0011](./adr/0011-catalyst-owns-knowledge-graph-runtime.md)).
The `feature-flags` package provides typed GrowthBook contracts and browser/Node adapters for behavior that has migrated to that platform; existing KB preview access remains persisted per user until its consumers migrate.

## Request flow (query/mutation)

Client side (`apps/frontend-manage/src/lib/apollo.ts`, pwa variant adds an `authLink` injecting `Bearer <participant token>` from sessionStorage): `retryLink → errorLink → createPersistedQueryLink(client.json hashes) → split(ws | http)`. URI is `NEXT_PUBLIC_API_URL` in the browser, `API_URL_SSR` during SSR; a custom `x-graphql-yoga-csrf` header satisfies Yoga's CSRF prevention.

In `apps/backend-docker/src/app.ts:prepareApp`, CORS and cookie parsing run before [session selection and rate limiting](./auth-model.md). `jwtMiddleware` verifies the cookie or bearer token with `@klicker-uzh/util:verifyJWT` and attaches the resulting user to the request. Yoga serves `/api/graphql` with `EnvelopArmor`, CSRF prevention and the persisted-operations gate described above. `packages/graphql/src/lib/context.ts:enhanceContext` supplies `prisma`, `redisExec`, `redisAssessmentExec`, `pubSub`, `emitter`, `hatchet`, `tasks` and the optional `user`. The health endpoint is `GET /healthz`.

Redis has three roles, one client each (`apps/backend-docker/src/index.ts`): **exec** (6379, live-quiz execution state), **assessment exec** (6381), **cache + pub/sub** (6380).

## Where logic lives

`packages/graphql/src/` is strictly layered:

- `builder.ts` — Pothos `SchemaBuilder` with `ScopeAuthPlugin`, `PrismaPlugin`, `ZodPlugin`; auth scopes defined once here (details in the API-layer page).
- `schema/*.ts` — Pothos types + root `query.ts`/`mutation.ts`/`subscription.ts`. Resolvers are **one-liners** delegating to services; auth is declared here via `t.withAuth(...)`.
- `services/*.ts` — all business logic, Prisma access, pubSub publishes. Also exported as the `HatchetHandlers` map consumed by workers (`packages/graphql/src/index.ts`).
- `graphql/ops/*.graphql` — hand-written client operations, prefixed `Q`/`M`/`S`/`F` → codegen → generated `src/ops.ts` + `src/public/{client,server}.json` and the tracked `src/public/schema.graphql` snapshot.

Frontends import generated documents from `@klicker-uzh/graphql/dist/ops` — never write inline gql.

## Async response pipeline

Student answers do not hit the GraphQL API. The path is:

1. `apps/response-api` (`createResponseServer`) accepts `POST /AddResponse`. The standard path emits `response-received:{authenticated|anonymous}`. The separate assessment-mode deployment validates the stable caller `submissionId`, correlation JWT, and Participant session; awaits `response-received:assessment` acceptance; returns the Hatchet event ID. One advisory assessment-Redis lookup answers a participant's repeat answer with `208` before transport; it fails open, and the processor's unique response key stays the durable guard.
2. `apps/hatchet-worker-response-processor` consumes those commands. For a covered assessment, `processAssessmentResponse` writes accepted/validated/terminal evidence keyed on the submission ID to the provider-neutral outbox, and commits `LiveQuizResponse` plus persisted/scored evidence atomically before re-emitting aggregation work. Uncovered assessments skip the audit evidence and preserve the ordinary response path.
3. `apps/hatchet-worker-general` runs aggregation plus scheduled work (publish/end scheduled activities, daily crons for group scores and random group assignments) — task definitions in `packages/hatchet/src/index.ts:prepareHatchetTasks`, handlers from `@klicker-uzh/graphql`.

Consequence: **publication, scheduling, and live-response features silently do nothing without a running Hatchet + workers** — mutations may even fail with `workflow not found`. The general worker selects its workflows via the `HATCHET_WORKFLOWS` env var (default: all), then applies the independent KB ingestion-worker and graph rollout gates before registration.

The backend also runs a homegrown boot-time data-migration runner (`apps/backend-docker/src/migration.ts:migrate`, currently an empty list) tracked in its own `Migration` table — distinct from Prisma migrations.

## Subscriptions

`graphql-ws` on the same HTTP server (`apps/backend-docker/src/index.ts`), backed by Redis pub/sub. End-to-end example: service publishes (`services/feedbacks.ts` → `ctx.pubSub.publish('feedbackCreated', …)`), subscription field filters by quiz id (`schema/subscription.ts:feedbackCreated`), frontend consumes via `subscribeToMore` (`apps/frontend-manage/src/components/interaction/AudienceInteraction.tsx`).
