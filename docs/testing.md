---
type: Testing Guide
title: Testing
description: Which test level to use when, what runs safely without services, the Playwright e2e stack and its seeds, and the CI test matrix.
timestamp: '2026-12-22'
tags:
  - testing
  - ci
---

# Testing

**There is no React component-test layer.** Vitest covers logic and server integrations, Playwright covers user flows in the browser. A Vitest test that renders HTML on the server proves neither hydration nor interaction. For everything visible, verify in a real browser.

## Key points

- Pure logic tests need no services. GraphQL tests need a disposable database, Redis and Hatchet.
- Destructive tests run only against the marked `klicker_test` database. Never mark an existing database to get past the guard.
- Run Playwright through `node util/run-playwright-host.mjs` on the host. Every run resets the database.
- Publishing and live-answer tests need the workers.
- List each new spec in `playwright/profiles.json`, or CI fails.
- State what a test does not prove, such as real model behavior or a real provider.

## Which level for which change

| Change                                          | Test                                                 | Command                                                       |
| ----------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------- |
| Pure logic (grading, util, markdown, export, …) | Vitest, **needs no services**                        | `pnpm --filter @klicker-uzh/grading test`                     |
| Chat logic                                      | Vitest                                               | `pnpm --filter @klicker-uzh/chat test:run`                    |
| GraphQL services and resolvers                  | Vitest with disposable PostgreSQL, Redis and Hatchet | `pnpm --filter @klicker-uzh/graphql test` in the devcontainer |
| Auth routing, cookies and handlers              | Vitest with a mocked identity provider               | `pnpm --filter @klicker-uzh/auth test:run`                    |
| Auth proxy and recovery pages as built          | Vitest against a production build                    | `pnpm --filter @klicker-uzh/auth test:built`                  |
| User flows                                      | Playwright                                           | `node util/run-playwright-host.mjs <args>` on the host        |
| Lecturer or student MCP                         | Vitest and [smoke scripts](#mcp-smoke-tests)         | `pnpm --filter @klicker-uzh/mcp-student test`                 |
| Office add-in                                   | Node test runner; saving needs a real PowerPoint     | `pnpm --filter @klicker-uzh/office-addin test`                |

**Do not run `pnpm run test:run` at the root without thinking.** It includes the GraphQL suite, which needs services and an empty test database. That suite runs in one process because its files share database state. Do not parallelize it.

What a test proves is limited by its seam. A synthetic SSE fixture proves how chat parses a stream, not that a provider works. Mocked tool output has the wrong shape if it skips the MCP envelope. State such limits instead of claiming more.

### Disposable database boundary

Everything that resets, seeds or cleans a database requires the database and login `klicker_test` **and** the database comment `klicker-disposable-test-v1`. Being on localhost or in CI proves nothing.

- A new destructive test or script must await `requireDisposableDatabase(client)` before its first query, on the same client that it will use. Check it again in the cleanup.
- Changing `DATABASE_URL` after Prisma was imported does not change the client's target.
- **Never add the comment to an existing database to get past a refusal.** Create a fresh environment ([retained volumes](../.devcontainer/README.md#retained-postgresql-volumes)).
- A refusal can mean a wrong login, a missing comment, a connection error, a set `PG*` variable, or a client that was used too early. Check these without printing connection strings.

The guard protects the repository's commands, not manual SQL.

## E2E stack and selector convention

**Run Playwright on the host, against the apps in the devcontainer.** The launcher starts the right devrouter profile, maps the URLs and the database port, and uses the host's browsers:

```bash
node util/run-playwright-host.mjs --project=chromium tests/A-login.spec.ts
```

- Never install browsers in the container. Direct `playwright test` calls fail on purpose before they can reset data.
- `pnpm playwright:host` runs the same launcher but fails when the host's dependencies are missing.
- Every run deletes and seeds the database. `--preserve-database` skips that for an existing synthetic baseline.
- The launcher derives the profile from `playwright/profiles.json` and stops everything outside it. Pass `--runtime-profile` when you need LiteLLM or MailHog.
- `--ci-runtime` serves production test builds as CI does. Use it to reproduce a CI failure. The launcher's last mode stays active for a plain `devrouter ensure .`; delete `.devcontainer/.runtime/playwright-ci-plan.json` and `playwright-dev-test` to return to normal development.
- Use one worker per environment, because cleanup resets shared identities.

Specs select elements by `data-cy`. The letter prefix sets the order. The Playwright seed is separate from the development seed ([Seeds](./data-and-migrations.md#seeds)). For writing and debugging specs, use the `klicker-playwright-e2e` skill.

### What a spec needs

- **Publishing, scheduling or ending an activity** needs the general worker (`live-quiz` or `full`). Otherwise mutations fail with `workflow not found`.
- **Live-quiz answers** need the response API and the response processor. Without them, the UI accepts answers that never arrive.
- **Feature flags** come from `playwright/util/mockGrowthBookServer.mjs` for the backend, and from each test's route mock for the browser.
- **Chat streaming:** `playwright/util/chat.ts` can deliver a response in chunks and pause it. A correct final text does not prove that the conversation stayed mounted.

Firefox and WebKit run only with `PLAYWRIGHT_RELEASE_MATRIX=true`, for release checks against production builds:

```bash
PLAYWRIGHT_RELEASE_MATRIX=true \
pnpm --filter @klicker-uzh/playwright exec playwright test \
  tests/Y-manage-assistant.spec.ts tests/Y-course-chat-drawer.spec.ts \
  --project=firefox --project=webkit
```

## MCP smoke tests

`apps/mcp-lecturer` and `apps/mcp-student` each have `smoke:local` (every tool against the seed) and `smoke:negative` (invalid tokens and missing rights). They need a seeded database and the running service; the student service also needs the GraphQL API.

- **Set `APP_ORIGIN_AUTH` to the value of the running server.** In the devcontainer it contains the workspace name. With a wrong value all negative cases still pass, for the wrong reason. Only the cases with a valid token reveal it.
- **CI covers only the lecturer service.** Run the student smoke tests locally before merging a change to it.

## CI matrix

Required checks, triggers and runners are described in [CI and deployment](./ci-and-deployment.md#required-branch-checks). For the tests themselves:

- **Unit, GraphQL and Playwright** have path filters and a `-status` job that always reports. Drafts skip the expensive jobs.
- **Playwright** builds once and runs eight shards. The sharder assigns whole files by past duration, so split a long spec only where each file can create its own data. `O1-live-quiz-core` and `O2-live-quiz-collaboration` repeat their setup for that reason.
- **Every active spec must be listed once in `playwright/profiles.json`**, or the shard plan fails.
- **Shared actions run from `v3`, not from the pull request.** A change to the artifact contract or the database provisioner takes effect only after it is on `v3`.
- **Playwright runs inside a container, GraphQL tests do not.** In Playwright jobs, services are reached by name (`hatchet:7077`), and the Hatchet token comes from the shared `/config` volume. Replacing the names with `localhost` breaks every shard.
- Coverage is uploaded for SonarCloud and has no threshold. The PWA uses the Node test runner and reports none.

### Playwright production frontend artifacts

CI serves the standalone production output. `util/playwright-next-runtime.mjs` packs it into `.next/playwright-runtime.tar`, and each shard extracts and verifies it. A missing or inconsistent artifact fails; there is no fallback to a development server. The backend still runs with synthetic flags and accepts arbitrary operations, so the result is not identical to production.

For framework upgrades, also check `.next/standalone` in all five apps and the service-worker files of control, manage and PWA.

## Before a pull request

Run `check:all`, the build, the focused tests for the logic you touched, and a browser check for visible changes. The hooks run no tests ([Git hooks](./getting-started.md#git-hooks)). Changes to the devcontainer scripts also need `pnpm run test:dev-runtime`.
