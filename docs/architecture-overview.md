---
type: Architecture Overview
title: Architecture Overview
description: System map of apps and packages, the request path from browser to resolver, the async response pipeline, and where business logic lives.
timestamp: '2026-12-22'
tags:
  - architecture
---

# Architecture Overview

**Outside development and test, the backend runs only GraphQL operations that it knows by hash.** It looks up the hash in `@klicker-uzh/graphql/dist/server.json` and rejects anything else (`apps/backend-docker/src/app.ts:usePersistedOperations`). Clients send hashes from the sibling file `client.json`. After every change to a `.graphql` operation or the Pothos schema, regenerate both as described in [Client operations and codegen](./graphql-api-layer.md#client-operations-and-codegen).

## Key points

- Lecturer, student and controller apps are Next.js pages-router apps that call one GraphQL API. `apps/chat` is the exception: app router, own route handlers, direct Prisma access.
- Business logic lives in `packages/graphql/src/services/`. Resolvers only delegate to it, and the Hatchet workers reuse it.
- Student answers bypass GraphQL. They go through `apps/response-api` and Hatchet workers.
- Without Hatchet and its workers, publishing, scheduling and live answers do not work.
- FalkorDB, document search and Redis hold derived or temporary data. PostgreSQL holds the product state.

## System map

Development ports are listed in [AGENTS.md](../AGENTS.md#repo-layout).

| App                                                  | Role                                                                                 |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `apps/backend-docker`                                | Main GraphQL API (Express and Yoga)                                                  |
| `apps/frontend-manage`                               | Lecturer UI (pages router)                                                           |
| `apps/frontend-pwa`                                  | Student PWA (pages router)                                                           |
| `apps/frontend-control`                              | Mobile controller for live quizzes (pages router)                                    |
| `apps/auth`                                          | Identity provider: Edu-ID OIDC and delegated login (Auth.js)                         |
| `apps/chat`                                          | AI chat, the only **app-router** app, with [its own conventions](./chat-platform.md) |
| `apps/mcp-lecturer`                                  | Internal MCP server behind the Manage assistant                                      |
| `apps/mcp-student`                                   | MCP server that gives chat the participant's practice tools                          |
| `apps/response-api`                                  | Plain HTTP endpoint that receives student answers                                    |
| `apps/hatchet-worker-general`, `-response-processor` | Background workers                                                                   |
| `apps/analytics`                                     | Python analytics service with its own Prisma client                                  |
| `apps/olat-api`, `apps/lti`, `apps/office-addin`     | LMS and Office integrations                                                          |
| `apps/docs`                                          | User-facing Docusaurus site, separate from this wiki                                 |

| Package                                       | Role                                                                          |
| --------------------------------------------- | ----------------------------------------------------------------------------- |
| `graphql`                                     | Schema, services and client operations                                        |
| `prisma`, `prisma-data`                       | Database schema and migrations; seeds                                         |
| `hatchet`                                     | Task definitions                                                              |
| `grading`                                     | Scoring math without side effects                                             |
| `feature-flags`                               | Typed GrowthBook contracts and adapters ([Feature flags](./feature-flags.md)) |
| `knowledge-graph`, `kb-management`            | FalkorDB client; lecturer UI for [knowledge bases](./knowledge-bases.md)      |
| `types`, `util`, `i18n`                       | Shared types; JWT, cookie and other helpers; translations                     |
| `shared-components`, `markdown`, `word-cloud` | Shared React components                                                       |
| `export`, `transactional`, `next-config`      | Excel exports; email templates; shared Next.js configuration                  |

FalkorDB serves the published knowledge graphs and can be rebuilt. Each build writes its own named graph ([ADR 0009](./adr/0009-kb-owns-two-derived-projections.md), [ADR 0011](./adr/0011-catalyst-owns-knowledge-graph-runtime.md)).

## Request flow (query and mutation)

**Client** (`apps/frontend-manage/src/lib/apollo.ts`): retry, error handling, persisted-query hash, then WebSocket for subscriptions or HTTP for the rest. The PWA adds a link that sends the participant token from `sessionStorage` as a Bearer header. The browser calls `NEXT_PUBLIC_API_URL`; server-side rendering calls `API_URL_SSR`. The header `x-graphql-yoga-csrf` satisfies Yoga's CSRF check.

**Server** (`apps/backend-docker/src/app.ts:prepareApp`): CORS, cookies, `jwtMiddleware`, then Yoga at `/api/graphql`. The middleware verifies the JWT and puts its payload on the request ([Auth model](./auth-model.md)). Yoga adds query limits (`EnvelopArmor`), CSRF prevention and the check for known operations.

**Context** (`packages/graphql/src/lib/context.ts:enhanceContext`): `prisma`, `redisExec`, `redisAssessmentExec`, `pubSub`, `emitter`, `hatchet`, `tasks`, and `user` when somebody is signed in.

Redis has three roles with one client each (`apps/backend-docker/src/index.ts`): live-quiz execution (6379), cache and pub/sub (6380), and assessment execution (6381). The health check is `GET /healthz`.

## Where logic lives

`packages/graphql/src/` has strict layers:

- `builder.ts` configures Pothos with its auth, Prisma and Zod plugins and defines the auth scopes.
- `schema/*.ts` holds the types and the root fields. Resolvers declare authorization and delegate to a service in one line.
- `services/*.ts` holds all business logic, database access and publishing of events. `index.ts` exports the task handlers as `HatchetHandlers` for the workers.
- `graphql/ops/*.graphql` holds the client operations, from which codegen creates typed documents.

Frontends import those documents from `@klicker-uzh/graphql/dist/ops` and never write inline `gql`. Details are in [GraphQL API layer](./graphql-api-layer.md).

## Asynchronous response pipeline

1. `apps/response-api` accepts `POST /AddResponse` and emits a Hatchet event. For assessments, it first verifies the correlation key and removes duplicates.
2. `apps/hatchet-worker-response-processor` grades the answer, updates the live results and emits aggregation events.
3. `apps/hatchet-worker-general` aggregates results and runs all scheduled work, such as publishing and ending activities.

If publishing fails with `workflow not found`, or an activity never starts, check the workers first ([Async and workers](./async-and-workers.md)).

The backend also has a small runner for one-off data fixes at startup (`apps/backend-docker/src/migration.ts:migrate`). It has its own `Migration` table, is currently empty, and is unrelated to Prisma migrations.

## Subscriptions

Subscriptions use `graphql-ws` on the same HTTP server and Redis pub/sub. For an example, follow `feedbackCreated`: published in `services/feedbacks.ts`, filtered by quiz in `schema/subscription.ts`, and consumed with `subscribeToMore` in `apps/frontend-manage/src/components/interaction/AudienceInteraction.tsx`.
