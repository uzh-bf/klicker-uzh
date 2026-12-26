# @klicker-uzh/playwright

Playwright E2E test suite for KlickerUZH — equivalent of the Cypress suite in `cypress/`.

## Structure

```
playwright/
  playwright.config.ts      # Config: multi-browser, data-cy testId, globalSetup
  global-setup.ts           # DB cleanup + seed (mirrors cypress before:run hook)
  tsconfig.json
  util/
    types.ts                # TokenData type
    constants.ts            # Seeded IDs, URLs, credentials
    fixtures.ts             # Extended test object with login helpers
  tests/
    A-login.spec.ts         # Login/logout workflows (equivalent of A-login-workflow.cy.ts)
```

## Local run

Inspect the launcher from a host shell without installing dependencies or
starting services:

```bash
node util/run-playwright-host.mjs --help
node util/run-playwright-host.mjs --version
```

Version output uses the locally installed Playwright version when readable;
otherwise it reports the declared requirement and labels the installation as
missing or its version as unavailable. The direct Node form works on a cold
checkout. The `pnpm run playwright:host` wrapper reaches the same launcher, but
pnpm rejects a missing or stale dependency install before running its script.
Keep that dependency guard enabled.

Run from a host shell at the repository root. The launcher starts or reconciles
the exact devrouter workspace, resolves its namespaced routes and database, and
keeps the Playwright process and browser binaries on the host.

Install Devrouter on the host; it is not a workspace dependency. The launcher
ignores `node_modules` executable directories, reports the selected absolute
path and version, and rejects a CLI older than `.devrouter.yml` before runtime
reconciliation. When multiple global installations exist, set
`KLICKER_DEVROUTER_BIN` to the intended executable's absolute path. It never
installs or upgrades the host CLI automatically.

CI installs its reviewed Devrouter release separately for read-only profile
planning. It continues to run Playwright in the official container without
starting Devrouter infrastructure.

```bash
# run all Chromium tests
node util/run-playwright-host.mjs --project=chromium

# run one spec
node util/run-playwright-host.mjs --project=chromium tests/A-login.spec.ts

# match CI: production test builds instead of the dev servers
node util/run-playwright-host.mjs --ci-runtime --project=chromium

# inspect the resolved workspace without printing credentials
node util/run-playwright-host.mjs --print-env
```

Direct local `playwright test` calls fail before database cleanup. Never run
Playwright or install its browsers inside the devcontainer. GitHub Actions keeps
using the official Playwright container directly.

## Fast local iterations

Explicit spec paths automatically select the union of their entries in
`profiles.json`. Broad runs and filters that cannot be resolved safely use the
`playwright` runtime profile, which excludes optional AI and email services.
Override inference with `--runtime-profile` before Playwright arguments.
Applying a profile reconciles the runtime downward: services outside the
selected profile (for example LiteLLM, MailHog or the local MCP process) are
stopped, so pass `--runtime-profile` explicitly when you need them running.

The one-time login link test in `A-login.spec.ts` reads the delivered message
from MailHog and skips when `MAILHOG_URL` is unset. CI sets it on the hosted
route only, because the MailHog image has no arm64 build. Locally, keep
MailHog running with `--runtime-profile manage,chat,email` and expose its port
8025 to the host, for example through a temporary `alpine/socat` container on
the workspace's compose network, then set `MAILHOG_URL` to that address.

Use one worker per runtime: specs share seeded identities and database-wide resets.
Concurrent shards require separate worktrees and complete isolated runtimes,
including PostgreSQL, Redis, Hatchet and report directories. A second browser
worker or a cloned database alone does not provide that isolation.

Normal runs clean and seed the synthetic database. `--preserve-database` is only
for debugging an existing baseline; it is not clean-run acceptance evidence.

## Mock model

The test runtime starts `util/mockModel.ts` next to the apps and points
`OPENAI_BASE_URL` at it, so a chat request that a spec does not replace in the
browser runs the real server route without a provider. It is built on
[aimock](https://github.com/CopilotKit/aimock), a test-only dependency. It
releases often, so upgrade it on purpose and rerun the chat specs. The model repeats the question;
directives such as `[[mock:drop]]` in the message select a failure or a tool
call and are listed in that file. Add a directive there instead of a second
mock server. aimock does not record the reasoning effort of a request, so assert
the stored `reasoningEffort` instead.

`Y-chat-model.spec.ts` covers the student chat, the owner preview and the Manage
assistant this way. It runs in CI only and is skipped by the host launcher.

## Exam chat

`Y-chat-assessment.spec.ts` covers the chat with `CHAT_ASSESSMENT_MODE=true`.
It starts that server itself from the shard's production chat build, with the
same mock model, so the real chat route runs. The spec runs in CI only and is skipped by the host launcher. It mints the
Edu-ID session cookie and does not cover the Edu-ID login itself or ingress
timeouts.

## Useful commands

```bash
# UI / interactive mode
node util/run-playwright-host.mjs --ui

# Headed Chromium only
node util/run-playwright-host.mjs --headed --project=chromium

# Show last HTML report
pnpm --filter @klicker-uzh/playwright show-report
```

## Writing new specs

Import the extended `test` and `expect` from `../util/fixtures.js`:

```ts
import { expect, test } from '../util/fixtures.js'

test.describe('My workflow', () => {
  test('does the thing', async ({ page, loginLecturer }) => {
    await loginLecturer()
    await expect(page.getByTestId('homepage')).toBeVisible()
  })
})
```

Available fixtures (mirrors Cypress commands):

| Fixture                          | Equivalent Cypress command              |
| -------------------------------- | --------------------------------------- |
| `loginLecturer()`                | `cy.loginLecturer()`                    |
| `loginLecturerControl()`         | `cy.loginLecturerControl()`             |
| `loginFreeUser()`                | `cy.loginFreeUser()`                    |
| `loginIndividualCatalyst()`      | `cy.loginIndividualCatalyst()`          |
| `loginInstitutionalCatalyst()`   | `cy.loginInstitutionalCatalyst()`       |
| `loginInstitutionalCatalyst2()`  | `cy.loginInstitutionalCatalyst2()`      |
| `loginInstitutionalCatalyst3()`  | `cy.loginInstitutionalCatalyst3()`      |
| `loginInstitutionalCatalyst4()`  | `cy.loginInstitutionalCatalyst4()`      |
| `loginStudentPassword(username)` | `cy.loginStudentPassword({ username })` |
| `loginStudent()`                 | `cy.loginStudent()`                     |
| `logoutUser()`                   | `cy.logoutUser()`                       |

If a spec needs seeded activity stubs (live quiz / microlearning / practice quiz / group activity), import `seedActivities` from `global-setup.ts` and call it in a `test.beforeAll`.

## Selectors

All selectors use `data-cy` attributes via `page.getByTestId(...)` — the config sets `testIdAttribute: 'data-cy'`, matching the Cypress convention used throughout KlickerUZH.
