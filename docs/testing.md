---
type: Testing Guide
title: Testing
description: Which test level to use when, what runs safely without services, the Playwright e2e stack and its seeds, and the CI test matrix.
timestamp: '2026-09-20'
tags:
  - testing
  - ci
---

# Testing

**There is no React component-test layer** (no @testing-library/react).
Vitest covers pure logic and server-side integrations; Playwright covers
browser user flows. Server-rendered HTML tests do not prove hydration or
browser interaction.

Coverage is published, not enforced. `test-unit.yml` and `test-graphql.yml` run their
existing Vitest suites with the v8 provider and upload LCOV as the `coverage-lcov`
artifact. The upload collects only reports directly inside `apps/*` and `packages/*`,
because a workspace-wide glob would also gather the pnpm-linked copy of every report
from `node_modules`. The SonarCloud analysis imports a report only when the producing
run belongs to the analyzed revision and recorded the same tested source tree, so a
report from another tree or base cannot become a metric. Imported reports are rewritten
so their `SF:` entries are repository-relative: the analysis resolves the package that
produced a report from the report path and the sources it records, and refuses to
import a report that matches no package or more than one. A source that only exists in
the producing checkout, such as a generated and ignored codegen output, stays in the
report and reads as absent coverage instead of failing the import. An upload that finds no
report fails its job, and a missing, pending, or unverified report leaves coverage "not
computed" in SonarCloud; no coverage threshold is armed yet. Suites that do not use
Vitest (the frontend PWA uses the Node test runner) publish no LCOV and are covered by
their own job results instead.

## Which level for which change

### Disposable database boundary

Destructive test setup, cleanup, test seeds and Prisma development commands
require the `klicker_test` database and login, plus the database comment
`klicker-disposable-test-v1`. The login must have no elevated PostgreSQL role
privileges. A localhost address, port forward, CI variable or `--force` is not
proof that a database is disposable. Never mark an existing retained database
to get past a refusal.

Every new destructive test setup, cleanup or test-seed entrypoint must await
`requireDisposableDatabase(client)` before its first database operation. Arm
the same actual client used for mutation; cleanup must also check it when setup
has failed. Do not substitute a hostname check or a separate verification client.

`packages/prisma/src/disposableDatabase.ts:requireDisposableDatabase` checks
the actual registered Prisma client and its captured connection string.
It rejects a client already used without the guard, checks the live identity
and marker before setup or cleanup, and gates each new pooled connection.
Changing `DATABASE_URL` after importing Prisma does not change that client's
destination. GraphQL tests no longer provide a default URL.

The repository reset, push, development-migration and seed wrappers validate
their destinations before invoking Prisma. Development migration requires a
separately marked `klicker_test_shadow`; migration diff guards its shadow replay
while allowing its main datasource to remain read-only. Configuration/schema
overrides, unsupported CLI flags and ambient `PG*` overrides are refused.
Production application access and `prisma migrate deploy` are unchanged.
These guards protect repository entrypoints, not arbitrary administrative SQL
or direct invocation of the installed Prisma binary.

Fresh self-contained volumes provision the dedicated test databases. Existing
volumes without them fail closed and require an explicitly approved fresh
disposable environment. The legacy `test:local` Compose helper is disabled
because it deletes shared volumes. Run the serialized GraphQL suite inside a
provisioned self-contained environment using
`pnpm --filter @klicker-uzh/graphql test` (config-derived).

On a refusal, stop destructive work. Without displaying connection strings,
check that the invoking process uses the intended disposable database/login,
that no ambient `PG*` override is present, and that the exact PostgreSQL service
completed fresh provisioning. The current sanitized refusal can represent a
connection failure, wrong identity/marker, or a client used before arming;
it does not identify which one. Do not retry reset blindly or print driver
errors, which can contain credentials. For retained volumes, follow the
[fresh-environment guidance](../.devcontainer/README.md#retained-postgresql-volumes).

### Test selection

| Change                                                                            | Test level                                                                                              | Command                                                                                                             |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Pure logic (grading, util, export, word-cloud, markdown, feature-flags core/Node) | package vitest — **safe without any services**                                                          | `pnpm --filter @klicker-uzh/grading test` (etc.); chat is the exception: `pnpm --filter @klicker-uzh/chat test:run` |
| React/browser feature-flag behavior                                               | browser verification; use e2e when a user flow covers it                                                | `npx agent-browser@0.32.2` against the adopting app                                                                 |
| GraphQL services/resolvers                                                        | `packages/graphql` vitest — needs marked disposable Postgres + Redis + Hatchet + `HATCHET_CLIENT_TOKEN` | `pnpm --filter @klicker-uzh/graphql test` inside the provisioned self-contained environment                         |
| Auth adapter against shared Prisma client                                         | disposable local PostgreSQL through the guarded Auth round-trip                                         | `pnpm --filter @klicker-uzh/auth test:prisma-adapter`                                                               |
| Auth routing, cookies and API handlers                                            | Vitest unit and handler integration projects; no database or real identity provider                     | `pnpm --filter @klicker-uzh/auth test:run`                                                                          |
| Compiled auth proxy and server-rendered recovery                                  | Vitest built-app integration project; requires an auth production build                                 | `pnpm --filter @klicker-uzh/auth test:built`                                                                        |
| UI / user flows                                                                   | Playwright e2e                                                                                          | `node util/run-playwright-host.mjs <args>` from the host; see routing below                                         |
| Office Add-in URL validation                                                      | Node's built-in test runner — safe without services                                                     | `pnpm --filter @klicker-uzh/office-addin test`                                                                      |

For server-paginated manage lists, browser coverage must exercise finite page
sizes, the opt-in `All` transition, the reset back to 50, and explicit
selection after `All`. When the fixture contains 200 eligible records, the
focused batch flow must verify that all 200 records remain usable and that the
mutation's returned count is reported without silent truncation. Runtime
failures after earlier per-record commits are not an atomicity guarantee of
the existing batch contract.

Assessment participant invitations are a bounded exception: the Manage page
offers only finite `10`, `20`, and `50` sizes, rejects CSV files above 1 MiB or
200 data rows before submission, and must verify page totals and page-one reset
after import or deletion.

The focused KB CRUD, ingestion, and signed-webhook suites deliberately avoid a real Hatchet client: CRUD and ingestion use test-only task stubs, and webhook tests use Prisma directly. They still run against real PostgreSQL and cover owner-scoped bounded history, atomic resource/run transitions, retry races, serving cutover, terminal-event ordering, material-category defaults and filtering, complete-KB ingestion summaries, bulk freshness reconciliation, conditional claims, repeated calls, and per-resource queue-failure compensation.

KB quota coverage must use real PostgreSQL for parent-row lock serialization, exact count/byte boundaries, pending tickets, tombstones, confirmation conversion, and cleanup release. Hatchet unit coverage owns persisted KB-scope rejection plus URL-size replacement arithmetic and the no-dispatch `KB_STORAGE_LIMIT_REACHED` transition.

KB graph accounting coverage also uses real PostgreSQL: `packages/graphql/test/knowledgeGraphAccounting.test.ts` proves same-owner semester-quota lock serialization, one-time success settlement, metered non-success settlement without publication, dispatch-failure release, cleanup-fenced late success, matching/stale/newer-build late-success reconciliation, bounded actual token/request aggregation, publication only after contract validation, and reservation hold on an invalid result. The disposable migration applies the durable dispatch-claim column before these tests. Pure W1 terminal-result, database-integer-bound, cost-configuration, and quota-drift validation remains in `kbGraphContract.test.ts`, `knowledgeGraphCost.test.ts`, and `knowledgeGraphConfig.test.ts`; `packages/hatchet/test/kbGraphIngestion.test.ts` proves worker-side kill-switch/opt-in/complete-reservation gates, pre-accounting fencing, accepted-but-uncorrelated dispatch holds, provider-status-only reconciliation failure, abort-before-slot-reuse for eight concurrent provider calls, and versioned-result handoff to the settlement callback.

Element-generation accounting also runs against real PostgreSQL. `packages/graphql/test/elementGenerationAccounting.test.ts` proves owner-semester lock serialization, idempotent concurrent starts, one-time settlement, unclaimed and stale-claim release, graph/element shared-quota enforcement, complete price configuration, legacy-row fencing, and an independent spend for every flashcard retry. Focused dispatch and lifecycle tests cover accepted-but-not-yet-visible question/initial-flashcard/retry fencing, exact retry recovery, deterministic preflight before spend claim, terminal success-without-artifact handling, and bounded Blob downloads.

KB scale coverage uses real PostgreSQL for tied keyset traversal, cursor/filter binding, owner isolation, tombstone hiding, immutable resource-page order during status changes, exact derived metrics, and all-or-nothing bounded bulk deletion. UI appearance and interaction have no component-test layer in this repository: verify the generated-operation typechecks, then exercise catalog/detail search, filters, inspector, selection/confirmation, active polling, EN/DE, and desktop/390 px layouts through the real delegated-login browser path.

**Never run root `pnpm run test:run` blind.** The graphql vitest config forces `pool: forks, singleFork: true` (serialized specs sharing DB state) — don't parallelize it.

The response-example foundation test uses the GraphQL local database suite and
creates its candidate and evidence rows directly inside the test fixture.
The development seed and focused Playwright journey also add deterministic
synthetic chatbot/examples for local review; none of these paths mutate
production data. A green GraphQL test proves the owner lifecycle and cascade
contract without relying on the development seed.

Auth tests live in `apps/auth/test/` and use the named Vitest projects `unit`,
`integration`, and `built`. `test:run` runs the first two; `test:unit` and
`test:integration` select them individually. Handler integration tests exercise
the real NextAuth library with mocked account/database operations and a local
synthetic OpenID Connect provider. They do not prove real Edu-ID compatibility
or database persistence; the guarded Prisma adapter suite remains separate.

The `built` project starts and stops its own production auth servers on random
loopback ports. It checks HTTP and HTTPS deployment policy, configured deep
links and initial recovery HTML without a database or external provider.
HTTPS policy is selected through `NEXTAUTH_URL`; the local HTTP listener models
an application behind a TLS proxy, not a TLS-handshake test. Build with
`pnpm exec turbo run build --filter=@klicker-uzh/auth... --concurrency=4` before
running it. The unit CI workflow runs all three projects, builds auth before
the built-app checks, and publishes coverage from the unit/handler suites.
Browser login and request-ordering journeys remain in `playwright/tests/A-login.spec.ts`.

For OpenAI-compatible chat stream changes, run
`apps/chat/test/openai-chat-streaming.test.ts` first. It injects an
OpenAI-compatible SSE response whose first tool call uses a sparse provider
index, so it proves provider conversion without a database, MCP server, or
model key. It is a local regression gate, not evidence that a real upstream
first turn works in staging.

For the local Klicker target evaluation adapter, run
`apps/chat/test/klicker-evaluation-target.test.mjs` here and the launcher's
`evaluation/tests/test-klicker-eval-wrapper.sh` in `klicker-uzh-catalyst` before any
credentialed run. Start the exact worktree with the developer
Foundry values mapped to `UPSTREAM_OPENAI_API_KEY` and
`UPSTREAM_OPENAI_BASE_URL` by the approved secret manager. The repository
wrapper does not require a personal operator or fetch secrets itself. Native
Infisical examples are documented in `klicker-uzh-catalyst`'s `evaluation/README.md`.

The VPN must be active. If the worktree runtime already exists with different
upstream values, stop that exact checkout and run the command again; ensure
does not replace environment values in an existing service container. The
target adapter reads only namespaced local API/Chat origins and seeded
participant credentials from the invoking shell, then removes those variables
from the evaluator child. The wrapper pins a loopback Chat Completions target,
one in-flight request, direct gpt-6-luna, and cleanup on every exit.

The local KB_doc_query canary is a transport check for authentication, thread
and message persistence, mode handling, and expected-tool evidence. It is not
FineCo quality evidence. Run the 20-case query only when
EXPERT_df_fineco_expert is already available through an authorized synthetic
binding with a finite response bound; otherwise record delivery_pending and
do not substitute the canary or establish a tunnel. Keep the existing
judge-only path separate: caller-provided `LITELLM_API_BASE` and
`LITELLM_API_KEY` (the wrapper fetches the key from Infisical when unset) are
not the developer-Foundry values injected into the local Chat container.

For OpenAI-compatible request-policy or prompt-cache changes, also run
`apps/chat/test/openai-cache-policy.test.ts` and
`apps/chat/test/prompt-cache-identity.test.ts`. These fixtures capture the
final synthetic Chat Completions and Responses JSON bodies, verify the default
exact-response bypass and custom-provider boundary, and assert public
`usage.inputTokenDetails` values for uncached input, cache reads, and cache
writes. They use no database, credentials, gateway, Redis, or paid model.
A passing fixture proves local AI SDK serialization and response conversion;
it does not prove a LiteLLM/provider cache hit, router resolution, production
behavior, latency, or cost impact. This is server-side request policy, so it
does not require browser evidence; add the normal browser path if the change
also affects UI, auth, redirect, cookie, or user-visible chat behavior.

For chat conversation-rendering changes, `playwright/util/chat.ts` also supports
`textChunks` and `chunkDelayMs` to deliver separate deltas through a browser
`ReadableStream`; `pauseAfterTextChunk` holds the stream at a deterministic
intermediate state until the test releases it. Use that seam to test the assistant
row while it is still streaming, and capture DOM identity around feedback clicks
when the bug concerns remounts or flicker. A passing final-text assertion alone
does not prove that the conversation stayed mounted.

The Office Add-in has a separate host boundary. Its pure URL contract runs under Node, while `check`, `lint`, `build:docs`, `verify:docs`, and `validate` cover compilation, source quality, the production bundle, exact deployment parity, and manifest acceptance. A browser run with a stubbed Office API verifies UI states only. Persistence, multiple content-add-in instances, and embedded evaluation rendering require a real PowerPoint sideload before release.

## Escape Room coverage

The focused GraphQL set is `escapeRoomCompletion`, `escapeRoomHintsAndReset`, `escapeRoomLifecycle`, `escapeRoomReset`, `escapeRoomRetentionAndProgress`, `qrScanContracts`, `qrScanPlacement`, plus the mode-specific suites. `escapeRoomGroupActivity.test.ts` covers ordered stage unlocking and masking, current-stage gating, response-shape and sample-solution rejection, transaction rollback, expiry, mixed content, QR grading without code persistence, shared lockout, completion, and concurrent answers to one stage. `escapeRoomLiveQuiz.test.ts` covers block activation masking, explicit start, ordered stages, hints, course-roster `NOT_STARTED` progress, reset authorization, and configuration round-trips; `escapeRoomTemplate.test.ts` runs separately because its generic template fixture owns process-global database initialization.

The ordered browser workflow lives in `playwright/tests/Z-escape-room.spec.ts`. It creates the shared questions once and registers each mode from `playwright/tests/escape-room/`. Group coverage authors and publishes the activity, starts one shared attempt from two participant sessions, verifies the shared lockout, that a stage cleared by one member unlocks the next stage for the other through polling, and completion, monitors and resets it as the lecturer, includes read-only content in the rendered stack, and captures English desktop plus German mobile evidence. Live Quiz coverage verifies block-setting edit restoration, participant start/lockout/completion/reload, cockpit progress, and lecturer reset, and plays a block with the classroom preset through a wrong answer, reveal, skip and bonus to the ranked cockpit row.

## E2E stack and selector convention

**Playwright is the sole e2e test suite.** All e2e specs live under `playwright/`.

Local Playwright has a strict host/container boundary. The canonical command is
`node util/run-playwright-host.mjs <args>` from a host shell. It reconciles the exact
devrouter workspace, maps every browser origin, discovers the workspace's
random loopback PostgreSQL port, and runs Playwright with host dependencies and
browser binaries. The `pnpm playwright:host` package script calls the same
launcher, but pnpm's `verifyDepsBeforeRun: error` check stops it before the
launcher runs whenever the host install is missing or stale. That is the normal
state of a devcontainer checkout. The launcher prints the stack mode before the
browser phase: Next dev servers by default or CI production test builds with
`--ci-runtime`, the runtime profile, and the database port. `--print-env` prints the workspace,
app URLs, and database host without running tests. Package scripts route to the same launcher, while
`playwright.config.ts` rejects direct local commands and every local container
before global setup can reset data. The devcontainer also sets a non-directory
browser path so browser installation fails there. GitHub Actions is explicitly
allowed and retains the direct official-container workflow.

For focused local checks against an existing synthetic baseline, pass
`--runtime-profile chat --preserve-database` before the Playwright arguments.
The explicit profile is validated by Devrouter. Database preservation skips
global cleanup and seed only for a local host-launcher run. An explicit request
in CI or without the launcher marker fails before setup instead of resetting
the database. Individual specs still own their fixture writes and cleanup. Use this only
when the required baseline already exists, and never against real course data.
Explicit spec paths infer the smallest runtime union from `playwright/profiles.json`.
Broad or unresolved filters use the maximal `playwright` profile. An explicit
`--runtime-profile` takes precedence. Applying a profile reconciles the runtime
downward and stops services outside it, so pass `--runtime-profile` explicitly
when optional services such as LiteLLM or MailHog must stay up. Normal database
cleanup and seeding remain
the acceptance default. Keep one worker for a shared runtime because per-spec
cleanup resets shared fixed identities; parallel shards need separate complete
worktree runtimes, including Redis and Hatchet.

To reproduce a CI result locally, add `--ci-runtime` before the Playwright
arguments. The launcher resolves the same Devrouter runtime plan as a CI shard
and writes it to `.devcontainer/.runtime/playwright-ci-plan.json`. While that
file exists, the devcontainer runs the plan's `build:test` and then CI's
`start:playwright:ci` instead of the dev servers. The apps keep the
workspace's routed HTTPS origins through `KLICKER_TEST_ROUTED_DOMAIN` in
`util/_with_local_test_origins.sh`. That script also blanks the Matomo
variables, so no test build, in CI or locally, reports synthetic page views to
the production analytics sites in `.env.production`. Each `--ci-runtime` run
rebuilds through Turbo's cache, so an unchanged tree restarts quickly.

Without the flag, the launcher removes the plan and writes
`.devcontainer/.runtime/playwright-dev-test`. The devcontainer then runs the
dev servers through their `dev:test` scripts, which load the backend's
synthetic feature flag fixture and test controller as CI's `start:test` does.
The remaining difference from CI is the dev server build. A plain
`devrouter ensure .` keeps whichever mode the last launcher run selected;
delete both marker files to return to ordinary development.

Specs click `data-cy` attributes ([Frontend Conventions](./frontend-conventions.md)). Specs are letter-prefixed for run order (`A-login-workflow` … `Z-credential-verification`).

|               | Playwright (`playwright/`)                            |
| ------------- | ----------------------------------------------------- |
| Local command | `node util/run-playwright-host.mjs <args>`            |
| Infisical env | `dev-playwright`                                      |
| Seed          | own `seedDatabase()` in `global-setup.ts`             |
| CI            | official Playwright container, 8-way shard, ready PRs |

The seed paths (dev `seedTEST.ts` and Playwright `global-setup.ts`) are **independent** — a fixture added to one does not exist in the other ([Data & Migrations](./data-and-migrations.md)). `*:raw` script variants skip Infisical. `_run_app_dependencies.sh` applies the schema with `prisma:push` without forcing a reset.

The Playwright stack starts
`playwright/util/mockGrowthBookServer.mjs` alongside the applications. The
test-origin wrapper points backend SDK evaluation at this synthetic feature
endpoint, while each browser test still controls its own public SDK
response with Playwright routing. This separation lets the learning-analytics
allow and deny tests exercise the real browser → persisted GraphQL →
backend-entitlement path without a live GrowthBook deployment or management
credential. The test wrapper shortens backend polling to 250 ms; production
keeps the package's 30-second default.

For authoring specifics, helper patterns, and failure triage, use the `klicker-playwright-e2e` skill ([.agents/skills/](../.agents/skills/)).

## E2E environment dependencies

The self-contained devcontainer uses two independent cold-start guards:
`devcontainer.json` waits for `postCreateCommand`, and the managed post-start
adapter requires the exact completion marker written at the end of successful
bootstrap. `bash util/test-dev-runtime.sh` covers missing, malformed,
symlinked, invalidated, and valid marker states plus the script ordering. This
is static lifecycle evidence; cold DevPod and Devsy startup remain the
provider-level acceptance check. The same harness proves the managed-process
liveness guard: a process that dies inside the grace interval fails startup
before any readiness probe, and a survivor advances into the readiness pass.

- The local Chat model simulation includes LiteLLM's `auto-router` (v1) and
  `auto-router-v2`, plus the GPT-6 Luna/Sol target aliases with GPT-5.6 fallbacks. Start it with
  `devrouter ensure . --profile chat,ai`; add `mcp` for the seeded synthetic
  tool path. Then verify the
  LiteLLM liveness endpoint, direct embedding/model probes, expected Auto V2
  routing decisions in LiteLLM logs, and the chat credits response before
  browser testing the `Auto Mode`/`GPT-6 Luna`/`GPT-6 Sol` picker. A real
  `UPSTREAM_OPENAI_API_KEY` is required for these calls; service health alone is
  not classification or answer-stream evidence.
- Tests that **publish, schedule, or end activities** need the Hatchet **general worker** running on top of the test stack — otherwise mutations fail with `workflow not found`. Use `live-quiz`, `manage,live-quiz`, or `full`; the worker needs `DATABASE_URL` pointed at the test DB ([Async & Workers](./async-and-workers.md)).
- **Live-quiz response tests** use `devrouter ensure . --profile live-quiz`.
  Startup proves Response API's `/healthz` contract plus live general and
  response-processor worker descendants before reporting ready. Without those
  processes and matching `APP_SECRET`/Redis/Postgres settings, the UI can
  accept answers that never reach cockpit/evaluation.
- The PWA course-chat drawer is covered in `playwright/tests/Y-course-chat-drawer.spec.ts`: modal relationships and focus containment, root isolation and restoration, multiple-chatbot selection, new-tab and iframe targets, the launcher being omitted inside an embed but kept in the standalone app, and both missing-participation and no-chatbot entry fallbacks.
- The Manage lecturer assistant is covered in `playwright/tests/Y-manage-assistant.spec.ts`. The suite covers the non-modal page interaction contract, compact modal isolation and focus restoration, cross-origin Escape and focus restoration, persistent context and change announcements, short mobile viewports, desktop-only size persistence, viewport-clamped size presets, breakpoint transitions that preserve the conversation, readiness loading state, retained resizing, in-session reset without iframe reload, trusted proposal revisions, complete correctness/feedback review, localized draft confirmation and parent-owned editor navigation, and proposal clearance above the composer. Its route-error cases prove that 401 and 429 responses render only the generic `chat-assistant-message-error` UI, do not leak the raw status/body or stack details into the transcript, and leave the composer able to complete a retry.
- GrowthBook-backed AI availability is covered in `playwright/tests/Y-ai-beta-availability.spec.ts`. The suite injects the authenticated capability query, verifies that an enabled-to-temporarily-unavailable transition keeps the AI entry visible but disabled with recovery guidance, confirms the direct Generate route remains a stable retryable state, and proves recovery without a full reload. Its explicit-denial case verifies that the AI entry remains hidden and the direct route stays unavailable. This is presentation evidence; backend authorization remains covered by the GraphQL and Chat contract tests.
- Ordinary Playwright runs and CI shards stay Chromium-only. Set `PLAYWRIGHT_RELEASE_MATRIX=true` to make the named `firefox` and `webkit` projects available for targeted release checks. Those projects must pass against production builds before release; a development-server result or browser-startup failure is environment evidence, not product compatibility evidence.
- `apps/chat/evaluation/manage-assistant` keeps the matching E7 readiness contract. Each case declares `assistant_text` or `transport_ui`: model-mediated faults must prove the expected zero-tool or `FORBIDDEN` tool-output condition and require a non-empty assistant message before the judge runs; assistant text, reasoning, tool outputs, route bodies, and the `Retry-After` header are all scanned for internal-detail leaks with payload-redacted diagnostics. Route-level 401/429 faults must match the exact public JSON/status/header contract. The 429 case exhausts a fresh dummy subject with invalid request bodies that return before model invocation, then captures the real limiter response. Run the deterministic contract suite with `cd apps/chat/evaluation/manage-assistant && uv run pytest -m offline -q`; live judged evidence remains a separate paid release gate.
- Markdown video integration is covered on genuine Manage element-editor and mobile PWA live-quiz surfaces in `playwright/tests/0-video-embed.spec.ts`. The spec verifies immediate YouTube/Kaltura iframes, ordinary-link behavior, the absence of horizontal overflow, and a rendered player ratio of 16:9 within tolerance on both surfaces.

## Lecturer MCP smoke tests

`apps/mcp-lecturer` has two smoke scripts on top of its mocked vitest unit tests (`pnpm --filter @klicker-uzh/mcp-lecturer run test:run`), both built on shared helpers in `util/mcpSmokeClient.mts`:

- `smoke:local` (`scripts/smoke.ts`) — happy path: initialize, list tools, walk every read/draft tool against the seeded lecturer (`USER_ID_TEST`/`COURSE_ID_TEST` from `packages/prisma-data/src/data/constants.ts`, created by `seedTEST.ts`).
- `smoke:negative` (`scripts/smoke-negative.ts`) — authZ/negative paths: garbage/wrong-secret/wrong-issuer/wrong-purpose/wrong-role/expired/no-lecturer-scope bearer tokens (all rejected with HTTP 401 at `initialize`, since FastMCP authenticates once per session and never re-checks the token on `tools/call`), a `manage:read`-only token (read tool succeeds; the draft tools are absent from `tools/list` and calling one by name comes back as an unknown tool, because scope is enforced by each tool's `canAccess` predicate at session creation), an unknown-but-well-formed course UUID (non-enumerating `FORBIDDEN`), a malformed course id (schema-validation rejection), a foreign `sub` (zero courses, not an error), and a leak check that none of the captured error messages expose a stack trace, `node_modules` path, or `DATABASE_URL`.

Both scripts need a migrated + seeded Postgres and a running `apps/mcp-lecturer` on the configured URL, with `APP_SECRET`/`APP_ORIGIN_AUTH` matching what the server booted with (`--help` on either script documents the env vars and defaults).

In the devcontainer, `APP_ORIGIN_AUTH` is the trap. The scripts default to the plain value in `.devcontainer/devcontainer.env`, but `post-start.sh` namespaces every origin per workspace before starting the services, so the running server's JWT issuer is `https://auth.klicker.<workspace>.localhost`. Export the namespaced value before running either script — read it off the live process with `tr '\0' '\n' < /proc/$(pgrep -f mcp-student | head -1)/environ | grep APP_ORIGIN_AUTH`. A mismatch does not fail loudly: every negative case still passes (the token is rejected, just for the wrong reason) and only the cases needing a _valid_ token fail, so treat those cases as the run's positive control and never read an all-negative pass as success on its own.

`apps/mcp-student` has mocked vitest units (`pnpm --filter @klicker-uzh/mcp-student test`) plus its own `smoke:local` (`scripts/smoke.ts`), which additionally needs a reachable GraphQL API because the server reads elements through the persisted client rather than Prisma. Its `smoke:negative` (`scripts/smoke-negative.ts`) mirrors the lecturer's: empty/garbage/wrong-secret/wrong-issuer/wrong-role/expired tokens, a plain participant session token (no `purpose`, `scope`, or `actor` claims — the case the purpose claim exists to reject), a lecturer MCP token, an unknown `actor` value, a token with no student scope, a `student:practice:read`-only token (`submit_practice_stack_answer` neither advertised nor callable), a forged `questionRef`, an unenrolled participant (no candidates), and the same leak check. **There is no `test-mcp-student` CI workflow** — only `test-mcp-lecturer` exists — so student-MCP changes get no automated service-level signal; run the smoke script locally before merging.

## CI matrix

Playwright's trusted shard action provisions a fresh `klicker_test` database
and login on each shard's private PostgreSQL service before reset or seed.
The login owns that database without superuser, role-management, replication
or row-security-bypass privileges. The database comment
`klicker-disposable-test-v1` identifies its disposable purpose and survives a
schema reset. Existing test roles or databases cause provisioning to fail;
partial failures require a fresh service, never adoption of existing data.
The provisioner ignores caller database URLs and targets only the fixed CI
service. It is not a local reset helper and must not be used to mark staging,
production or a retained development database.

Both runner routes load this action from trusted v3. A candidate PR cannot
change its own provisioning action. Local PostgreSQL reset/seed proof is
therefore required before changing the action, followed by a non-skipped
postmerge shard run. The action logs its provisioner checksum so that run can
be matched to the reviewed source.

The path-filtered `test-unit` workflow runs the chat, grading, markdown, and util
suites with one frozen install. It builds Prisma, types, grading, and util once,
then keeps each suite as a separately visible step. The chat suite runs against
a PostgreSQL 15 service; the workflow resets that disposable test database
before the suite and enables the account-usage integration cases. Later suites
still run after an earlier test failure, but not after setup or
dependency-build failure. Draft
PR updates skip this job; use its manual dispatch for exact-head proof without
marking a draft ready. This single-job workflow is not a required branch
protection context and needs no companion status gate.

`test-graphql` spins Postgres ×2, hatchet-lite, and Redis and retains a
path-filter job plus the required always-reporting `test-graphql-status` gate.
`test-olat-api` uses workflow-level path filters so irrelevant changes create no
job, while relevant changes still run its Docker Compose test stack. Playwright
uses a path-scoped filter and compiles once before running the 8 shards.
Eligible same-repository public PRs (non-draft, non-bot, rollout enabled or
canary) run the changed-path prepare and build in the Playwright container on
the `public-pr-arm64` runner group through the reusable
`public-pr-playwright-shards.yml` workflow, which runs eight concurrent shards
across the two-host public pool; pushes, fork PRs, bots, private
repositories, and disabled rollouts keep all eight shards on GitHub-hosted
runners. Draft PRs never enter either route: the caller skips the reusable
execution workflow and `test-playwright-status` reports an explicit successful
skip, so no Playwright worker is allocated until the PR is marked ready. Both paths
preserve the same artifact names and feed the route-aware
`test-playwright-status` gate, which requires exactly one of the hosted or
public-PR routes to be selected. The workflow tars the five `.next` trees before
artifact upload and extracts them in each shard so Turbopack's runtime
dependency symlinks survive the cross-job handoff. Each shard also restores the
generated GraphQL client map from the built package because Turbo cache hits do
not restore generated source files. Dedicated `-status` fail-open gates remain
for the required multi-job workflows (`test-graphql`, `test-playwright`).
Playwright cancellation is job-scoped: hosted stages cancel only their matching
predecessors, while the public reusable-workflow call cancels the complete older
public route. The required status gate deliberately has no concurrency group,
so a stale reporter waiting for GitHub-hosted capacity cannot block current
filtering, builds, or shards. Public container jobs also trust the exact mounted
`GITHUB_WORKSPACE` after checkout because its host and container owners differ.
The public route executes composite build and shard actions from trusted `v3`,
not from the pull-request checkout. A pull request therefore cannot make a new
runtime package available to its own shards merely by adding that package to
the artifact path. Bundle a new runtime dependency into an already transferred
service artifact, or land the trusted artifact-contract change on `v3` first;
inspect the downloaded artifact when a built package is missing at shard
startup.

`test-mcp-lecturer` remains a separate path-filtered service workflow. It runs
unit tests, migrates and seeds Postgres, boots the built server, then executes
`smoke:local` and `smoke:negative`. Its required always-reporting
`test-mcp-lecturer-status` gate stays separate from the consolidated unit suites.
Each CI shard also carries an explicit runtime profile from
`playwright/profiles.json`. Every active spec must appear in that manifest
exactly once; missing, stale, or duplicate entries fail the shard-plan check.
The timing-aware sharder emits the sorted union of its specs' profiles, then
`devrouter profile plan` expands and validates that selection against
`playwright/runtime-contract.yml` without starting or inspecting a runtime. The
trusted planner assigns candidate-only specs to `full`. The runtime adapter
resolves a union containing `full` through the explicit `playwright` Devrouter
profile, which includes every CI-supported application but excludes local-only
MCP, LiteLLM, and MailHog resources.
CI installs `@devrouter/cli` version `0.5.1` through
`.github/scripts/install-devrouter.sh` in a job-local tool prefix, with install
scripts disabled. The shard action uses the trusted control checkout's installer
and passes its absolute executable path to the runtime adapter, including for
older caller branches. The codebase-check job uses the same installer for real
profile-contract tests. No Docker or SSH setup runs through this CLI in CI.
Local launchers use the host installation, excluding workspace executable bins,
and check its version against `.devrouter.yml` before runtime access. Set
`KLICKER_DEVROUTER_BIN` to an absolute host executable when PATH is ambiguous.
Devrouter is not a repository dependency; update the reviewed CI tool release
alongside `.devrouter.yml` when raising the required version.
The repository-owned contract maps app identities to literal Turbo filters and
loopback readiness endpoints, constrains managed services, and requires the
exact process marker. `util/playwright-profile-runtime.mjs` remains a thin
consumer: it checks the exact contract path and binding keys, rejects shell-like
filters and non-loopback endpoints, and passes filters as distinct arguments.
It waits for every selected app endpoint before Playwright runs, including apps
outside Devrouter's normal startup readiness subset. Contract, resolution, or
adapter failures stop the job; there is no full-stack fallback. GitHub's fixed
Postgres, Redis, and Hatchet service containers remain present because job
services are created before workflow steps run. Both the hosted and public ARM64
routes use this same contract.

The timing-aware sharder assigns whole spec files; it cannot divide one serial
spec across runners. Long workflows must therefore split only where each new
file can establish its own database and browser state. The live-quiz suite uses
`O1-live-quiz-core.spec.ts` for management, execution, and content, and
`O2-live-quiz-collaboration.spec.ts` for sharing, access, PIN, and word-cloud
flows. The second file deliberately repeats cleanup and common-question setup
because it may run in a different disposable shard. Do not remove that setup or
introduce cross-file ordering assumptions.

**Hatchet tokens differ per workflow, because `test-playwright` is the only one that runs inside a `container:`.** `test-graphql` runs straight on the runner, so it reaches Hatchet at `localhost` and reads its boot-minted token with `docker exec`. Inside a container job neither works: service containers resolve by service **name** (`hatchet:8888` / `hatchet:7077`, exactly like the `postgres:5432` the same job already uses), and the Playwright image ships no Docker CLI. So `test-playwright` shares `/config` with the Hatchet service through the `hatchet_lite_config` volume and reads `/config/authdisabled-token` directly. Do not "simplify" those hostnames to `localhost` — every shard then fails in `Prepare .env files` before a single test runs. The HTTP token API is not a fallback: `hatchet-lite-dev` disables auth and answers `POST /api/v1/tenants/{id}/api-tokens` with 401 for every caller. The token's own claims always say `localhost`, which is harmless — `packages/hatchet/src/client.ts` passes `host_port`/`api_url` explicitly, and process env beats the `.env` templates for both `node --env-file` and `dotenv`.

**Git hooks run no application test suites** (pre-commit = identity guard +
`check:all` + identity guard, pre-push = outgoing-commit identity guard +
`build`). `util/check-git-identity.sh` rejects the exact selector fixture
identity in repository configuration, effective author/committer state, or
outgoing commit authors, committers, or co-author trailers. Outgoing means not
yet reachable from a remote-tracking ref: commits that already reached any
remote (typically through a v3 sync merge) were scanned when they were first
pushed and are skipped on later pushes. The pull-request
check repeats the commit-range guard on GitHub, where local hooks cannot be
assumed, and bounds the range at the PR merge base so merged upstream history
is not re-scanned. The second pre-commit check catches any test that mutates Git
configuration while `check:all` runs. The Prisma package check regenerates the
raw Prisma 7 client before typechecking; no generated-source patch remains.
Clean CI jobs therefore do not depend on generated files left by an earlier
build or cache restore. The Auth adapter round-trip is intentionally separate
because it writes and removes disposable local rows. The expectation before a
PR: `check:all` + build + targeted tests for touched logic + browser evidence
for UI changes; CI is the real e2e gate.

For the assistant release matrix, run the two targeted specs explicitly:

```bash
PLAYWRIGHT_RELEASE_MATRIX=true \
pnpm --filter @klicker-uzh/playwright exec playwright test \
  tests/Y-manage-assistant.spec.ts \
  tests/Y-course-chat-drawer.spec.ts \
  --project=firefox --project=webkit
```

Keep this separate from the ordinary eight-shard Chromium matrix so normal PR cost does not triple. Use the official Playwright 1.58.2 runtime or another environment with matching browser binaries and record the browser versions.

Root typecheck includes the Playwright compiler surface through its package `check` script. Compiler/toolchain upgrades also cover the test build and Docs production build; the exact commands live in `klicker-testing-verification`. Playwright uses strict TypeScript compilation.

Check-only configs must state their no-output role with `noEmit`. When they extend a declaration-emitting config, `noEmit` alone does not disable declaration portability analysis: GraphQL and Prisma therefore also set `declaration: false` and `declarationMap: false`. Incremental checks use `tsconfig.check.tsbuildinfo` rather than overwriting the emitting compiler's state. The full compiler-role matrix lives in [Getting Started](./getting-started.md#toolchain-verified-2026-07-07).

For framework upgrades, `pnpm run build:test` delegates to each Next app's canonical production build with `NODE_ENV=production`: Turbopack for auth/chat and Webpack for control/manage/PWA. `start:test` serves the resulting standalone server, not a development server or a test-mode Next build. All five Next builds use their canonical `tsconfig.json`; the three PWA apps reserve `tsconfig.check.json` for raw package checks that must exclude stale development validators. Inspect `.next/standalone` for all five apps and the service worker, Workbox, and custom worker outputs for control/manage/PWA. Treat configuration inspection as **config-derived**; call the artifacts verified only when the command, date, and tested SHA are recorded.

Escape Room Group Activity tests must include a participant belonging to multiple groups in one course. Start and hint requests must select the routed group explicitly and prove that the server rejects a missing or unauthorized group identity instead of choosing an arbitrary membership.

Live Quiz Escape Room changes also run `apps/response-api/src/escapeRoom.test.ts`, `packages/util/src/escapeRoomResponseGate.test.ts`, the response processor deduplication suite, and the PWA response parsing test. These tests cover exact-origin CORS, close-vs-response coordination, pending-event removal, and participant-claim recovery as well as ordinary enforcement. Browser verification must use the real response API and worker path; a GraphQL-only or mocked answer path does not exercise Live Quiz attempt enforcement.

### Playwright production frontend artifacts

`util/playwright-next-runtime.mjs` packages each standalone server, `.next/static`,
and generated public assets into `.next/playwright-runtime.tar`. The existing
trusted CI archive carries this file even though it excludes `.next/standalone`.
Each shard extracts it into a fresh temporary directory, verifies its app, build
command and build ID, and starts `server.js` with `NODE_ENV=production`. Missing
or inconsistent artifacts fail startup; there is no development fallback. The
receipt in the build and startup logs identifies the artifact actually served.

The scoped `KLICKER_PLAYWRIGHT_FIXTURES=1` setting enables only local image
optimization and the existing synthetic GrowthBook proxy. It does not disable
PWA plugins, service workers, production optimizations, or standalone output.
Backend test mode still owns synthetic feature flags, coverage instrumentation,
and arbitrary GraphQL operations used by the harness. CI frontend parity does
not imply that these backend fixtures or the deployed image digest are identical
to production. Local `playwright:host` uses the development runtime for fast
iteration, and `--ci-runtime` serves the CI production test builds when a local
run must match CI; required CI and explicit production browser checks provide
acceptance.

## Local recovery regression checks

`pnpm run test:dev-runtime` runs the shell process/readiness regressions,
the HTTP readiness deadline tests, and `util/test-recover-bootstrap.sh`.
The recovery suite uses synthetic commands and temporary files, checks pinned
consumer sources and mounted-source refusal, and never invokes real Docker or
initializes a database. The existing runtime CI step runs this command.

The MCP parent-repair acceptance suite is a separate manual integration check:
inside the provisioned self-contained container at `/workspaces/klicker-uzh`,
run `LOCAL_MCP_SEED_TEST=1 node apps/chat/scripts/test-local-mcp-seed.mjs`
after building its util dependency. Set `DATABASE_URL` to the isolated
`mcp_postgres:5432` disposable fixture database, retaining its restricted
`klicker_test` identity. The harness rejects the ordinary database destination.
It operates on the real Prisma schema using synthetic fixture rows and verifies
ownership, credential rotation and rollback. Existing transport credentials are
restored afterward; run it only while the synthetic fixture is not being used.
It is not currently scheduled in CI; a passing shell recovery check does not
claim MCP transaction coverage. Do not print connection strings or supply
remote/production database credentials to this command.
