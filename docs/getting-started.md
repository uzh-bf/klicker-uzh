---
type: Guide
title: Getting Started
description: Toolchain, first-time setup, infrastructure bring-up, dev-server paths, and the exact failure signatures a fresh clone produces.
timestamp: '2026-08-31'
tags:
  - environment
  - onboarding
---

# Getting Started

**The one thing to get right first: use pnpm 12.** A stale pnpm major (e.g. a Volta shim serving 9.x because `VOLTA_FEATURE_PNPM` is unset) can **rewrite `pnpm-lock.yaml`** or reject the workspace configuration. Run `pnpm --version` and confirm `12.x` before installing; if the lockfile got churned, `git checkout pnpm-lock.yaml` and reinstall with pnpm 12.

## Toolchain (pins updated 2026-10-15)

Aligned to Node `24.21.0` and pnpm `12.11.2` across the entire workspace, including the self-contained devcontainer. Pinned in root `package.json`: `volta.node = 24.21.0`, `volta.pnpm = 12.11.2`, `packageManager = pnpm@12.11.2`. Keep the Dockerfiles, CI actions/workflows, `.tool-versions`, and Playwright cache contract aligned with the root pin; `.github/scripts/pnpm-toolchain-pins.test.cjs` checks that contract. The production Dockerfiles drop `pnpm` and `turbo` after installing production dependencies, keeping their vendored dependencies out of scanned runtime images.

Playwright executes trusted composite actions from `refs/heads/v3`, even for candidate branches. A pnpm upgrade therefore needs a coordinated trusted-control update before candidate CI: updating only the local action files does not change the remote action that `pnpm/action-setup` runs. Preserve the trusted-action boundary; do not point public PR jobs at candidate orchestration to work around a version mismatch.

The Alpine app Dockerfiles retain `npm --ignore-scripts` while installing the toolchain, then explicitly run the pinned pnpm package's `install.js` to provision its native executables. pnpm 12 otherwise leaves shebang-less placeholders: a shell can run them, but direct child-process execution on Alpine can fail with `ENOEXEC`. Only pnpm's native setup is allowed here; other package lifecycle scripts stay disabled. The devcontainer's normal npm installation already runs this setup, while Corepack uses pnpm's separate Node entrypoint.

The workspace TypeScript baseline is `~6.0.3` across all packages, including `apps/office-addin`. The Office Add-in uses the browser/bundler contract (`target: ES2022`, `module: ESNext`, `moduleResolution: Bundler`, `noEmit`) and explicitly loads the `office-js` global types required by TypeScript 6. No syncpack exception is needed.

Code-quality tooling (config-derived) runs on the host and in CI, never baked into the devcontainer image. **Biome** (`biome.json`) is the formatter and general linter for code (TS/JS/JSON/CSS) with the house style (no semicolons, single quotes, `es5` trailing commas, 2-space indent, line width 80) and import organization via its assist; it **excludes** `playwright/` (Biome mangles Playwright `test.describe.serial()` chains), which **Prettier** formats along with all Markdown/YAML. **ESLint** stays only as the Next.js safety net (`pnpm run lint` via Turbo, per-app `eslint .`). **Knip** (`knip.json`) reports unused files/deps/exports; **Gitleaks** (`.gitleaks.toml`) scans for secrets. In CI, formatting, types, syncpack, and Gitleaks are **blocking**; Biome lint and Knip are **advisory** during the migration.

Compiler settings follow the code's runtime and build owner:

| Role                                       | Compiler contract                                                                                                                                                                                                                                |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Next.js application                        | `target: ES2017`, `module: ESNext`, `moduleResolution: Bundler`, `jsx: react-jsx`, and the Next TypeScript plugin                                                                                                                                |
| Emitted Node application or library        | `module: NodeNext`; declare `types: ["node"]` when the build needs Node globals; use incremental build info only when the build owner preserves outputs and matching state atomically, and emit declarations only for packages that publish them |
| Browser or bundler-owned source            | Bundler resolution; source-only packages use `module: preserve` and `noEmit`                                                                                                                                                                     |
| Node-only script source                    | `module: NodeNext` with `noEmit`; the runtime transpiler owns execution                                                                                                                                                                          |
| Check-only config extending an emit config | `noEmit`; disable inherited declarations when declaration portability is outside the check's purpose, and keep incremental state separate from the emitting build                                                                                |

Two TypeScript 6 traps show up in emitting Node configs. A check config whose `include` covers `vitest.config.ts` can stay green while the emitting build has lost Node ambient types — always run the emitting build itself after config or dependency changes, and declare `types: ["node"]` when the build needs Node globals rather than relying on automatic type-root discovery ([solution note](./solutions/build-error/emitting-tsconfig-loses-node-types.md); the actual breakage there was an inconsistent pnpm install state, not the `baseUrl` removal). And under `module: NodeNext`, importing a JSON file needs an import attribute: `import hashes from '@klicker-uzh/graphql/dist/client.json' with { type: 'json' }` (`apps/mcp-student/src/graphqlClient.ts`).

`apps/mcp-lecturer` and `apps/mcp-student` declare `engines.node: 20.x` while the workspace runs Node 24; their `volta` block extends the root pin, so this is a stale declaration that only surfaces as an install warning — do not copy it into a new app.

The workspace does not use TypeScript project references or `tsc -b`, so `composite` is not a package-role marker. Emitted packages use `incremental` only when their build preserves outputs and matching state atomically; Prisma's Rollup build deliberately does not because it deletes `dist` while TypeScript's parallel build-start hook may read its cache. Separate compiler invocations also use separate build-info files: no-output checks cannot overwrite emit state, and Export's library and CLI Rollup builds own distinct caches. Do not choose `NodeNext` or `Bundler` by package location alone: choose it based on whether TypeScript/Node must resolve the emitted runtime imports or another bundler owns that job.

## Onboarding Paths

You can set up the environment in three ways:

### Path A: Self-contained Devcontainer (Recommended)

Fresh volumes provision the restricted `klicker_test` login, the application
test database of the same name and `klicker_test_shadow`. Both databases carry
the disposable marker required by reset, seed and development migration.
Existing volumes are not adopted or marked automatically. If bootstrap refuses
an old database, preserve it and use an explicitly approved fresh disposable
environment; do not bypass the guard. See [Testing](./testing.md#disposable-database-boundary).

Clone-and-run via a self-contained devcontainer — no Infisical, no external
EduID, no `/etc/hosts` edits needed. The default `full` profile runs every
routed app plus the two Hatchet workers. Dependency-aware profiles select only
the needed app roots, optional services, and managed processes while keeping
Postgres and Hatchet as the boot-critical base.
The lecturer MCP server (`apps/mcp-lecturer`, port 7081) and the student MCP server (`apps/mcp-student`, port 7080) start automatically with the rest of the stack (`package.json:dev:container`); both have no external route, and `apps/chat` reaches them in-container.

Before starting either checkout kind, install the devrouter version required by
[`.devrouter.yml`](../.devrouter.yml) and run `devrouter setup --yes` once.

1. **Start and prove the checkout:**
   ```bash
   devrouter ensure .
   ```
   The same command owns primary and linked checkout startup. It prints the exact DevPod ID when an interactive shell is needed.
2. **Accessing the apps:**
   - **Mode 1 (Primary checkout):** Stable routes such as `https://manage.klicker.localhost` plus the fixed localhost application ports; the database listens on an ephemeral loopback port or `db.klicker.localhost:5432` through the router. Lecturer login is `lecturer`/`abcd`.
   - **Mode 2 (linked checkout):** Routes linked-worktree traffic over HTTPS at `https://manage.klicker.<workspace>.localhost`. Requires:
     1. Complete the host prerequisite above before starting the linked checkout.
     2. From an existing linked worktree, start and prove the environment with:
        ```bash
        devrouter ensure .
        ```
        Use `devrouter workspace up <branch-name>` from the main repository to create a new worktree. Do not use bare `devpod up` or manual route-token loops; `ensure` owns the persisted identity, Git mount, overlay, aliases, runtime proof, and routes together.
     3. Those namespaced hosts only work because `allowedDevOrigins` in `packages/next-config/index.js` is `['**.localhost']` in development (and `undefined` in production) — Next's implicit `*.localhost` matches a single label only. If that glob ever stops covering a worktree host, the symptom is an app that serves HTML but never hydrates, with no obvious error.
3. **Logs:** The dev servers auto-start inside the container. View logs via `devrouter exec . -- tail -f /tmp/dev.log`.
4. **Browser E2E:** Run Playwright from the host with `node util/run-playwright-host.mjs --project=chromium <spec>`. The launcher reconciles the routed devrouter workspace, maps the app URLs and seed database, and reuses the host browser cache. Never install Playwright browser binaries in a DevPod. The existing global setup resets and reseeds the mapped database, so use only a disposable local test runtime.

Choose an application profile such as `manage`, `pwa`, `chat`, or
`live-quiz`. Add the orthogonal `ai`, `mcp`, `email`, `eduid`, or `db` capability
only when needed; for example, `devrouter ensure . --profile chat,ai,mcp`,
`devrouter ensure . --profile manage,eduid` for Edu-ID login through the
local OIDC mock, or `manage,db` to route Postgres at
`db.klicker.<workspace>.localhost:5432` for host tools. Capability-only profiles run no Turbo app process. Omitting
`--profile` keeps the compatibility default `full`. Profile unions are additive
and order-insensitive, and a warm transition does not recreate the app
container or reset persistent data.

Parallel task work should use one linked worktree per task and the smallest
matching profile. A Manage-only task uses `manage`; Chat AI uses `chat,ai`;
tool-calling work adds `mcp`; email work adds `email`; Edu-ID login work adds
`eduid`. Independent worktrees keep separate app caches, database state,
routes, and processes while sharing only the package-download cache. Do not
default every parallel worktree to `full`, because that starts LiteLLM, MCP,
MailHog, every routed app, and both workers in each environment. The Turbo
local cache is shared across all worktrees and bounded in size/age; see
[Local Disk and Caches](./local-disk-and-caches.md) for the cache layout and
the `clean:cache` / `clean:generated` / `clean:worktree` / `disk:usage`
commands.

Playwright is the deliberate toolchain exception. Run
`node util/run-playwright-host.mjs <args>` from the host; the launcher calls
`devrouter ensure`, resolves the exact worktree routes, and connects the host
Prisma setup to that workspace's random loopback PostgreSQL port. The browser
and Playwright process never enter the devcontainer. Direct local Playwright
commands fail before database cleanup, and the devcontainer blocks browser
downloads. GitHub Actions keeps its existing official Playwright container.

For OpenRouter-backed Chat, follow the host-side `rs-infisical-operator`
workflow in [AGENTS.md](../AGENTS.md). Use only seeded or synthetic content;
do not copy credentials into the repository or use raw Infisical injection.

`post-start.sh` keeps Klicker's environment and origin setup local. Host-side
`devrouter ensure` delivers its matching process helper to the exact validated
container, then invokes the adapter. Devrouter records its owned process
group and fingerprints the workspace, command, adapter bytes, selected profile,
and declared non-secret origin environment in
`/tmp/devrouter-process-klicker-dev.state`. An exact repeat is idempotent,
stale owned groups are replaced boundedly, unknown processes are never killed,
and a failed profile transition restores the last usable generated config.

The Dev Container waits for `postCreateCommand` before managed post-start.
Post-create publishes a fixed container-local completion marker only after the
destructive bootstrap and generated runtime inputs succeed; post-start checks
that marker before it reads those inputs or starts a process. If the marker is
missing or malformed, treat the workspace as incompletely bootstrapped and use
the [guarded recovery procedure](../.devcontainer/README.md#guarded-retained-runtime-recovery). A warm profile switch never manufactures the
marker or reruns database bootstrap. The `ROOT` contract in
[post-create](../.devcontainer/post-create.sh) and
[post-start](../.devcontainer/post-start.sh) canonicalizes
`KLICKER_DEVCONTAINER_ROOT` once and uses that same checkout for every
repository-local path. Post-create invalidates any earlier completion marker
before it validates the configured root, so an invalid override cannot expose a
stale successful bootstrap.

Devrouter owns generic process lifecycle and route readiness. `ensure` verifies
the selected routes and can spend one container recreate when an exact
workspace is alive but an application remains unhealthy. The repository-owned
semantic checks perform one bounded `.next` repair only after a known route
repeatedly returns the stale-route signature. The adapter also primes Manage's
course list and a synthetic course-detail URL within one bounded deadline.

The consumer version is pinned in `.devrouter.yml`; this pin covers normal
managed startup, not the separately reviewed retained-recovery callback.
The devcontainer image contains no devrouter package or helper, and
`devcontainer.json` does not run the managed adapter independently.

The image does include the repository's development toolchain: pnpm `12.11.2`, uv `0.11.12`, and the Python 3.12 selection used by analytics CI. This keeps `pnpm run check:all` reproducible inside the container.

Before Compose starts, `.devcontainer/initialize.sh` creates the external
Docker volume `klicker-uzh-pnpm-store-v1`. Every worktree mounts that volume at
`/pnpm/.pnpm-store`, so package downloads are reused dynamically. The
worktree's `node_modules`, `.next`, and PostgreSQL volumes remain isolated.
Removing the shared store is destructive cache cleanup: stop every consuming
Klicker DevPod first and remove only that exact volume. Never use broad Docker
pruning for this cache.

`devrouter doctor --repo .` is the static check. `devrouter ensure .` is the runtime authority: it resolves the checkout-specific overlay and fails unless the actual container aliases, Git mount, managed process, and routes agree.

Klicker's runtime guard adds profile-scoped semantic readiness. It
fingerprints the dependency graph, checked-out commit, Next.js route structure,
and app configuration. A true managed start preserves each worktree's
`.next/dev` output, while a changed dependency fingerprint refreshes the
persistent `node_modules` volume with a frozen, local-first install.
Auth must answer `200 application/json` at `/api/auth/providers` so its
catch-all sign-in route is checked, not only its homepage. Unauthenticated Chat
must answer `401 application/json` on a nested API route; the shell pages of PWA, manage, and control must answer
`2xx` HTML or a redirect. Response API must answer `200` JSON at `/healthz`,
and `live-quiz` requires live general and response-processor worker descendants
of the exact managed Turbo process. Repeated `404 text/html` responses on such known-existing
routes identify stale route-table state and trigger one full `.next` cleanup
for the affected apps plus one managed restart. Any other stable response fails
without deleting caches, so data-driven 404s stay application failures.

Run the read-only semantic check inside the exact workspace:

```bash
devrouter exec . -- pnpm run dev:doctor
```

Run `pnpm run test:dev-runtime` for the shell-level guard checks.

### Path B: Host-based Setup (Legacy)

Runs all services on your host machine. Needs Traefik (`*.klicker.com` reverse proxy), mkcert, `/etc/hosts` configurations, and Infisical for secret injection.

```bash
pnpm --version        # must print 12.x
pnpm install          # ~20s cold; peer warnings are pre-existing
pnpm run build        # 21 production-mode turbo tasks, ~1.5min; needs NO secrets
pnpm run check        # typecheck — only passes AFTER build (generated artifacts)
```

Order matters: on a fresh clone, `pnpm run check` fails in ~19 packages until `pnpm run build` has produced the Prisma client, GraphQL codegen output, and package dists. The root build script forces `NODE_ENV=production`, even when the devcontainer exports `NODE_ENV=development` for live apps. Direct checks for the five Next apps are self-contained with respect to Next-generated route types: each app runs `next typegen` before `tsc --noEmit`, so those ignored types do not require a prior app build. Workspace dependency builds are still required; CI builds changed packages before checking them. Git hooks normally run the full pre-commit `check:all` and pre-push `build` paths, which fail hard without `node_modules` and the required workspace-generated artifacts. Regular, non-executable Markdown additions and modifications under `docs/`, `project/` and `.agents/skills/` can use host formatting, parsing and document-policy checks against exact Git content. A push qualifies only for one linear fast-forward of an existing non-integration branch from its checked-out HEAD. New branches, integration branches, multiple refs, mode changes and uncertain validation policy retain the full build. Secret and identity scans remain in place.

### Path C: Cloud Sessions

A Claude Code cloud session has no devrouter runtime. The apps run directly on
the machine, and `util/cloud-dev.sh` starts them:

```bash
bash util/cloud-dev.sh start                  # lecturer UI, API and auth
bash util/cloud-dev.sh start manage,live-quiz # also student app, controller, response API, workers
bash util/cloud-dev.sh exec -- <command>      # run a command with the apps' environment
bash util/cloud-dev.sh stop                   # stop the apps, keep the services and data
```

The script starts the services from the devcontainer's Compose file, installs
and builds the packages, seeds the database if it is empty, and waits until each
app with an HTTP endpoint answers. The apps are at
`http://<app>.klicker.localhost:<port>`. Use these names instead of
`localhost`, because the login cookie belongs to `klicker.localhost`. The
script needs the Node and pnpm versions pinned in `package.json`, and network
access to `pkg-containers.githubusercontent.com` for the Hatchet image.

- **Memory:** a session has 16 GB. A full build needs up to 11 GB and runs out
  of memory next to several dev servers. Stop the apps before `pnpm run build`
  and before a push, because the pre-push hook runs the same build.
- **Proxy:** cloud sessions send HTTPS through a proxy. The script adds the
  service names to `NO_PROXY` and `no_proxy`. Without them the Hatchet workers
  fail with a gRPC "Protocol error". Start workers by hand only through
  `util/cloud-dev.sh exec`.
- **Git hooks:** set `KLICKER_GIT_HOOK_RUNTIME=host`.
- **Generated files:** `next dev` writes an untracked `AGENTS.md` into each app.
  Do not commit these files.
- **Limits:** Edu-ID login and model access for chat are not set up. The
  Playwright suite needs devrouter, so it runs in CI.

### Git hooks with isolated container dependencies

Git hooks use `util/run-git-hook.mjs` to run dependency-backed checks where
dependencies are installed. By default, the dispatcher uses `devrouter exec` for the exact
checkout; start that runtime explicitly before committing or pushing. Hooks
never start services or disable pnpm dependency validation.

In container mode, plain `node`/`bash` checks run in the container too. Only
the host contract tests listed in `HOST_CHECK_TASKS` stay on the host, and a
commit runs them only when it stages a root-level file or a path under
`.devcontainer/`, `.github/`, `.husky/`, `packages/next-config/`, `playwright/` or `util/`; CI runs
them on every change. Those commits need the root tooling dependencies in this
checkout; an ancestor checkout's installation does not count. Install them
explicitly:
`pnpm --filter @klicker-uzh/monorepo install --frozen-lockfile --ignore-scripts`.
`--ignore-scripts` also skips husky, and Git silently runs no hooks when the
worktree's `.husky/_` is missing, so install them once per worktree with
`node util/run-git-hook.mjs install`. It fails when the hooks are still absent.
This partial host install does not change the default container routing.
`KLICKER_GIT_HOOK_RUNTIME=container` explicitly retains that routing.
`KLICKER_GIT_HOOK_RUNTIME=host` explicitly selects a complete native installation.
Hooks never install dependencies automatically.

Secret scanning, identity checks, staged-file discovery and the listed host
contract tests stay on the host. Container formatting reuses the staged-format rules with
literal filenames and refuses partially staged files; fully stage or unstage
those files first. It does not stash, rewrite files or modify the index.
Independent checks do not inherit Git's hook environment, preventing temporary
Git fixtures from operating on the committing repository.

Manage, PWA and Control production builds opt into their existing strict
`tsconfig.check.json`, excluding development-generated route validators.
Development retains `tsconfig.json`; no type errors are ignored. This allows
the pre-push build to run after local development without deleting `.next`.

## Failure signatures (fresh clone / wrong state)

| Exact error                                                                                                                   | Cause                                                                                                                                          | Fix                                                                                             |
| ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `sh: run-p: command not found` + `husky - pre-commit script failed`                                                           | `node_modules` missing                                                                                                                         | `pnpm install` (pnpm 12)                                                                        |
| `ERR_PNPM_ABORTED_REMOVE_MODULES_DIR_NO_TTY`                                                                                  | pnpm 12 found `node_modules` from another pnpm major; headless shell can't confirm purge                                                       | `pnpm install --config.confirmModulesPurge=false`                                               |
| `ERR_PNPM_LOCKFILE_CONFIG_MISMATCH` … `"overrides" configuration doesn't match`                                               | `CI=true` forces frozen install after a wrong-major pnpm rewrote the lockfile                                                                  | `git checkout pnpm-lock.yaml`, non-frozen install with pnpm 12                                  |
| `Bind for :::5432 failed: port is already allocated`                                                                          | another stack holds the host port (also seen on 6379, 7077/8888, 80/443)                                                                       | `lsof -nP -iTCP:5432 -sTCP:LISTEN`, stop the other stack                                        |
| ~19 packages fail `pnpm run check` on fresh clone                                                                             | generated artifacts missing                                                                                                                    | `pnpm run build` once, then check                                                               |
| A known page or nested API route answers HTML 404 although it exists in the checked-out branch (for example Chat's chat list) | stale Next.js development route state                                                                                                          | `devrouter ensure .`; it verifies and repairs this signature once                               |
| Manage assistant answers 500; chat log shows `OPENAI_API_KEY is required for the Manage assistant`                            | the devcontainer sets `OPENAI_BASE_URL` but never `OPENAI_API_KEY`; the Manage route throws instead of falling back like the participant route | set any non-empty `OPENAI_API_KEY` for `apps/chat` (the local LiteLLM proxy accepts any bearer) |

## Infrastructure (Docker Compose)

`docker compose config` resolves **without any secrets** (verified) — inline defaults cover the infra layer. Services and host ports from [docker-compose.yml](../docker-compose.yml):

| Service                                | Port(s)          | Role                                                     |
| -------------------------------------- | ---------------- | -------------------------------------------------------- |
| postgres                               | 5432             | primary DB                                               |
| redis_exec                             | 6379             | live-quiz execution state                                |
| redis_assessment                       | 6381             | assessment execution state                               |
| redis_cache                            | 6380             | response cache + pub/sub                                 |
| mailhog                                | 1025 / 8025 (UI) | local SMTP sink                                          |
| hatchet                                | 7077 / 8888 (UI) | workflow engine                                          |
| reverse_proxy_docker / \_macos / \_wsl | 80 / 443 / 8090  | Traefik (`*.klicker.com`) — pick the variant for your OS |
| litellm                                | 4000             | chat model proxy                                         |

Two traps:

- **The compose project name derives from the directory name.** A git worktree therefore gets its own parallel container/volume set — but the same host ports. Only one stack variant can run per machine.
- **`_run_app_dependencies.sh` is interactive and self-destructing for agents.** It has two `confirm` prompts, a foreground `docker compose logs -f`, and `trap cleanup INT TERM HUP EXIT` that runs `./_down.sh` — a headless agent running it will hang, then tear down the stack it just started on shell exit. Headless path: run its steps individually (`./util/sync-schema.sh` → certs on macOS → `docker compose up -d <services>` → `.github/scripts/wait-for-infra.sh` → hatchet token → `prisma:push`).

## Running the apps (config-derived — not executed in the wiki engagement; verify on your machine)

Two paths, depending on whether you have Infisical access:

1. **Full path**: `pnpm run dev` — injects secrets via `util/_run_with_infisical.sh` (requires an authenticated Infisical CLI; validates env names `dev`, `dev-assessment`, `dev-playwright`, `dev-cleverreach`, `stg`, `prd`) and serves via Traefik on `*.klicker.com` (needs `/etc/hosts` entries + mkcert certs; mirrors production cookie/domain behavior).
2. **Localhost path (no secrets)**: `pnpm run dev:raw` — hit apps directly: backend 3000, pwa 3001, manage 3002, control 3003, chat 3004, auth 3010, response-api 7078.

Compose infra needs no secrets; the app dev servers are the secret consumers.
The legacy Compose database is not a supported target for guarded reset, push,
development migration or test seeds. Use the provisioned self-contained
container and the [raw migration and seed sequence](./data-and-migrations.md)
instead (config-derived). Retained volumes are not adopted automatically; see
[retained PostgreSQL volumes](../.devcontainer/README.md#retained-postgresql-volumes)
before rebuilding an old checkout. Seeded test credentials are documented in
the [AGENTS.md test-credentials section](../AGENTS.md) — never copy the values
into other documents.

## Agent addendum

- **Never start dev servers unprompted** ([AGENTS.md](../AGENTS.md) rule). Skills that need a running app say so explicitly and own the cleanup (`./_down.sh`).
- **Browser verification**: always `npx agent-browser`, never bare `agent-browser` — a global install conflicts with Volta's Node shim and fails with "Could not execute command".
- **Turbo persistent dev tasks must set `"cache": false`** in [turbo.json](../turbo.json); otherwise Turbo can replay stale `EADDRINUSE` logs from a previous failed `dev:test` run while nothing is actually listening.
- **Any non-`NEXT_PUBLIC_` env var an app must see when started through a turbo task (`dev`, `build`, `test`) has to be listed in `turbo.json` `globalEnv`**, or task runs and cache invalidation won't see it. This is not limited to Infisical-managed secrets: Turborepo runs in strict env mode here (no `envMode` or `globalPassThroughEnv` key), so an unlisted var is stripped from the task environment even when the container shell exports it — including vars set in `.devcontainer/devcontainer.env`. Symptom: `process.env.YOUR_VAR` is `undefined` inside the app while `echo $YOUR_VAR` in the same container prints a value. Two things legitimately bypass this rule: `NEXT_PUBLIC_*` vars are picked up by turbo's Next.js framework inference, and Next loads `.env`/`.env.local` itself. The production image is **not** a bypass — only its runtime entrypoint (`node apps/chat/server.js`) is turbo-free, while its build stage runs `pnpm run build` → `turbo run build`, so anything inlined at build time (`next.config.ts` reads, values baked into the standalone bundle) still needs a `globalEnv` entry even when the Dockerfile declares a matching `ARG`. Confirm a var is listed with `pnpm exec turbo run dev --filter=<pkg> --dry=json | jq '.globalCacheInputs.environmentVariables.specified.env'`. In the per-task `environmentVariables` block, `specified.env` and `configured` are empty because this repo declares no per-task `env`; framework-inferred `NEXT_PUBLIC_*` vars show up under `inferred`.

### Klicker chatbot evaluation

The evaluation launcher, LiteLLM judge, metrics, ground truth and judge context
live in the `klicker-uzh-catalyst` repository under `evaluation/` (run
`pnpm run eval:klicker` there). Everything that runs Klicker chat code stays in
`apps/chat/`: the local evaluation target, trajectory driver and runner,
numeric reference, budget ledger, spend guard and context renderer in
`scripts/`, and the synthetic trajectory corpora in `evaluation/`. The catalyst
launcher loads the target from a klicker-uzh checkout set by
`KLICKER_REPO_ROOT`.
Eval mode judges an existing QA artifact; it does not test Klicker's
authenticated chat target.
