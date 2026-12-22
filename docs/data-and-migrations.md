---
type: Data Layer
title: Data & Migrations
description: Split Prisma schema, the migrate→sync→build ritual, seeding paths, typed Json fields, and schema-level gotchas.
timestamp: '2026-12-22'
tags:
  - backend
  - prisma
---

# Data & Migrations

**Every schema change has four steps.** Run them inside the devcontainer:

```bash
# 1. edit packages/prisma/src/prisma/schema/<area>.prisma
pnpm --filter @klicker-uzh/prisma run prisma:migrate:raw   # 2. create and apply the migration, generate the client
pnpm run prisma:sync                                       # 3. copy the model files to apps/analytics
pnpm run build                                             # 4. rebuild the client and everything that uses it
```

Without step 3, Analytics silently works with an old schema. `util/sync-schema.sh` does not touch the two files that belong to Analytics, `py.prisma` and `datasource.prisma`. If the API changes, also update the GraphQL types ([API layer](./graphql-api-layer.md)).

Development migrations work only with the restricted `klicker_test` login and marked databases, which the devcontainer provisions. From the host, prefix commands with `devrouter exec . --`. Never use the Infisical wrappers to reset, push, migrate or seed staging, production or a database you want to keep. See [the test database boundary](./testing.md#disposable-database-boundary).

**Checking drift:** `prisma:diff:raw` only reads `DATABASE_URL`, but replays all migrations into `SHADOW_DATABASE_URL`. The shadow must be a disposable, marked `klicker_test_shadow`. Never point it at real data. A diff against a local database says nothing about production.

## Key points

- Write migrations that the previous app version can live with, because it keeps running while the migration is applied.
- Only databases marked as disposable may be reset, pushed or seeded. Never bypass that guard.
- There are three independent seeds: development, Playwright and the demo for new lecturers.
- A production seed starts as a dry run. A late addition is a new round, never a rerun.
- After a failed migration, read the logs first. `migrate resolve` changes only the bookkeeping.

## Client and schema layout

- The schema is a folder, `packages/prisma/src/prisma/schema/`, split by area. `js.prisma` holds only generators, `datasource.prisma` only the provider. URLs live in `prisma.config.ts`.
- Import the shared client from `@klicker-uzh/prisma`. `createPrismaClient` is the only place that constructs the PostgreSQL adapter.
- Prisma 7 no longer generates the client or seeds after a migration. The repository scripts generate explicitly; seeding is a separate command.
- Analytics uses `prisma-client-py` with `enable_experimental_decimal = true`. Keep that flag while shared `Decimal` fields exist.
- `apps/backend-docker/src/migration.ts` is a separate runner for one-off data fixes at boot. It is currently empty and has nothing to do with Prisma migrations.

## Migrations

Keep one reviewable migration per change. Migrations may contain data backfills. Do not reset a shared development database just to produce a clean migration.

### Deployment migrations

`prisma migrate deploy` runs automatically as an ArgoCD PreSync hook before each staging and production rollout. [CI & Deployment](./ci-and-deployment.md#deployment-migrations) covers the image and its scope. For authors, two rules follow:

- **Migrations must be backward-compatible (expand and contract).** The previous app version keeps running while the hook migrates. Split a rename or removal across releases.
- **Review locks.** There is no `lock_timeout`. A statement that waits for an exclusive lock blocks application queries for up to ten minutes.

`prisma:deploy:prod` applies migrations from a workstation. Use it only when the hook is unavailable.

### Recovering a failed migration hook

A failed hook blocks every sync to that environment.

1. **Read the logs first.** Find the job with `kubectl get jobs -n <ns> -l app.kubernetes.io/component=migrate`, then `kubectl logs job/<name> -n <ns>`. Jobs stay until the next sync. Logs can contain row data, so clean them before sharing.
2. **Classify the failure.** `ImagePullBackOff`: the tag has no migrator image. Connection error: sync again. SQL error: continue with step 3.
3. **A SQL error leaves a half-applied migration.** Later runs stop with `P3009`. `prisma migrate resolve` changes only the bookkeeping. Undo the partial change by hand, then run `prisma:resolve:prod` with `--rolled-back`, or finish it by hand and use `--applied`.
4. **A killed job is the same case.** The CLI ignores `SIGTERM`, so the deadline of 600 seconds or an eviction ends in `SIGKILL`. A leftover session can hold the advisory lock for a short time.
5. **For an urgent app-only fix**, set `migrator.enabled: false`, sync, and enable it again. Track the second step.
6. **A migration that should not have run** needs a compensating migration. Rolling back the app leaves the schema ahead, and the hook creates no restore point.

After a Prisma major upgrade, run the migrator image instead of only building it ([ADR 0001](./adr/0001-automate-db-migrations-via-argocd-presync-hook.md)). Against an empty PostgreSQL, it must apply everything, report nothing on a second run, and **fail** without `DATABASE_URL`:

```bash
docker build -f packages/prisma/Dockerfile -t migrator-check .
docker run --rm --network <net> -e DATABASE_URL="$URL" migrator-check
```

A first installation into an empty namespace needs the PriorityClasses before the hook runs, or `migrator.priorityClassName` unset.

## Seeds

Three independent paths create data. Changing one does not change the others:

| Path             | Source                                                        | Used by                                    |
| ---------------- | ------------------------------------------------------------- | ------------------------------------------ |
| Development seed | `packages/prisma-data/src/data/seedTEST.ts`                   | Local databases                            |
| Playwright seed  | `playwright/global-setup.ts`                                  | End-to-end tests                           |
| First-login demo | `packages/graphql/src/services/accounts.ts:seedDemoQuestions` | New lecturers who opt in; never backfilled |

To rebuild a disposable database, run this inside the devcontainer. It deletes all data:

```bash
pnpm --filter @klicker-uzh/prisma run prisma:reset:raw --force
pnpm --filter @klicker-uzh/prisma run prisma:push:raw
pnpm --filter @klicker-uzh/prisma-data run seed:raw
```

The `*:qa` variants fail the same guard on purpose. Their names do not permit changes to staging.

### Production batch seeds

`seedCourseAwards.ts` adds points and badges that were earned outside Klicker. Each batch is a _round_ in `courseAwardRounds.ts`, with its payload in the gitignored `_local/` folder.

```bash
ROUND=<key> pnpm --filter @klicker-uzh/prisma-data seed:prod:course-awards:prepare  # optional
ROUND=<key> pnpm --filter @klicker-uzh/prisma-data seed:prod:course-awards          # dry run
ROUND=<key> DRY_RUN=false pnpm --filter @klicker-uzh/prisma-data seed:prod:course-awards
```

- The write starts only if production still matches the state that the dry run recorded.
- **A late addition is a new round, never a rerun.** Otherwise people are paid twice.
- Points earned inside Klicker are already on the leaderboard and never belong in a payload.
- **Do not derive microlearning completion from `ParticipantActivityPerformance.completion`, `completedCount` or `startedCount`.** They can be empty although responses exist, and then award nobody. Use `QuestionResponse`.

### Dedicated demo participants

`seed:demo-participants` reconciles the dedicated accounts for the lecturer demos. The accounts, courses and secret names are defined in `packages/prisma-data/src/scripts/2026-08-24_seed_demo_participants.ts`. The default and `--readback` only read. `--apply` writes and needs all password mappings:

```bash
rs-infisical-operator --profile klicker-prd run \
  --map DATABASE_URL=DATABASE_URL \
  -- pnpm --filter @klicker-uzh/prisma-data run seed:demo-participants --readback
```

The script changes leaderboard participation only, never access. Do not add its password variables to `turbo.json`, which would pass them to unrelated tasks.

## Auth adapter check

`pnpm --filter @klicker-uzh/auth test:prisma-adapter` tests `@auth/prisma-adapter` against the shared client. Run it only on a disposable local database.

## Typed Json fields

A `/// [TypeName]` comment on a `Json` field maps to a declaration in the `PrismaJson` namespace in `packages/graphql/src/types/app.ts`. Add both. Fields that chat reads also need the declaration in `apps/chat/src/types/app.d.ts`.

## Schema-level gotchas

- **Never check a Prisma `Decimal` for truthiness.** It is an object, so `Decimal(0)` is truthy. Convert it with a `toNumber()` helper and compare with `!= null` (see `packages/graphql/src/services/chatbots.ts`).
- **A participant email is unique only per login type** (`@@unique([email, isSSOAccount])`). The same address can exist once as a manual and once as an SSO account, so a query by email alone can return the wrong one. Service logic must prevent new duplicates (`packages/graphql/src/services/accounts.ts`).
- **One enabled knowledge base per chatbot is a SQL invariant.** Prisma cannot express the partial index `KBChatbot_one_enabled_per_chatbot_key`, so keep it in every migration that touches the table.
- **Unmeasured resources reserve the maximum.** A new URL counts as 25 MiB until the worker measures it. Upload tickets reserve their declared size. Never create either with zero bytes.
- **Lock the knowledge base before its resources**, and lock resources in sorted order. Pagination relies on `createdAt` never changing.
- **Do not delete a user through the cascade.** `KB.owner` cascades and would remove the rows that external and blob cleanup needs. An account-deletion workflow must first delete every knowledge base properly.
- **`KB_SOURCE_GATEWAY_KEY` opens every tenant's sources by design.** Treat a leaked key as an incident for all tenants.
- **Graph quota is integer-only and transactional.** `KBGraphBuild.costStatus` prevents double settlement and `dispatchClaimedAt` marks a possible provider call. See [Knowledge bases](./knowledge-bases.md#quota).

## Export package (`packages/export`)

- Prisma can infer nested `ElementInstance` and `ElementBlock` selects as `never`. Define explicit row types where the query runs and cast once there.
- Sheet names are limited to 31 characters and must differ in more than upper and lower case. Remove duplicates by the lowercase name (`exportCourse.ts`).
- An `autoFilter` over only a header row makes Excel report a corrupt file. End the range at the last data row, and skip the filter on empty sheets (`exportCourse.ts:addSheet`).
