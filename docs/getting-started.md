---
type: Guide
title: Getting Started
description: Toolchain, devcontainer and host setup, git hooks, dev servers, and the exact failure signatures of a broken checkout.
timestamp: '2026-12-22'
tags:
  - environment
  - onboarding
---

# Getting Started

**Get pnpm 12 right first.** An older pnpm (for example through a Volta shim without `VOLTA_FEATURE_PNPM`) can rewrite `pnpm-lock.yaml`. Check that `pnpm --version` prints `12.x` before you install. If the lockfile changed, run `git checkout pnpm-lock.yaml` and install again with pnpm 12.

## Key points

- Use the devcontainer: `devrouter setup --yes` once, then `devrouter ensure .`. It needs no secrets.
- Start the smallest profile that covers your work, for example `--profile manage`.
- Run commands and unit tests inside the container, but Playwright on the host.
- Commit and push hooks need the running container. They never start it.
- When something breaks, look up the message under [Failure signatures](#failure-signatures) first.

## Setup A: devcontainer (recommended)

It needs no secrets, no Edu-ID and no `/etc/hosts` entries. Install the devrouter version required by [`.devrouter.yml`](../.devrouter.yml), then:

```bash
devrouter setup --yes                     # once per machine
devrouter ensure .                        # start and check this checkout
devrouter exec . -- tail -f /tmp/dev.log  # logs
devrouter exec . -- <command>             # run anything inside
```

- The primary checkout serves `https://manage.klicker.localhost`; a linked worktree serves `https://manage.klicker.<workspace>.localhost`. Create worktrees with `devrouter workspace up <branch>`. Never use bare `devpod up`.
- **Choose the smallest profile.** `devrouter ensure . --profile manage` starts far less than the default `standard`, which runs all ordinary apps. Application profiles are `manage`, `pwa`, `chat` and `live-quiz`; add `ai`, `mcp`, `email`, `eduid` or `db` as needed. For chat with tools, use `chat,ai,mcp`.
- Test logins are listed in [AGENTS.md](../AGENTS.md). Never copy them into other documents.
- Existing database volumes are never adopted as test databases. If the bootstrap refuses one, keep it and create a fresh environment.
- Run Playwright from the **host**, never inside the container ([Testing](./testing.md#e2e-stack-and-selector-convention)).
- `devrouter exec . -- pnpm run dev:doctor` checks the running apps without changing anything.

The [devcontainer README](../.devcontainer/README.md) covers profiles, recovery, retained volumes and the local Edu-ID mock. [Local disk and caches](./local-disk-and-caches.md) covers cleanup. For chat with real answers, see [OpenRouter local chat](./solutions/integration/openrouter-local-chat-runtime.md).

## Setup B: host (legacy)

```bash
pnpm install
pnpm run build   # needs no secrets
pnpm run check   # passes only after the build
```

- `pnpm run dev` injects secrets through Infisical and serves `*.klicker.com` through Traefik. It needs `/etc/hosts` entries and mkcert certificates.
- `pnpm run dev:raw` starts without secrets on the ports listed in [AGENTS.md](../AGENTS.md).
- [docker-compose.yml](../docker-compose.yml) provides PostgreSQL, three Redis instances, MailHog, Hatchet, Traefik and LiteLLM. The project name comes from the directory, so two worktrees create separate containers that fight over the same ports.
- The Compose database does not support the guarded reset, migration and seed commands. Use the devcontainer for those.
- **Agents must not run `_run_app_dependencies.sh`.** It waits for input, follows logs, and tears the stack down when the shell exits.

## Toolchain

Node 24 and pnpm 12 are pinned in the root `package.json`. Dockerfiles, CI actions and `.tool-versions` must match; `.github/scripts/pnpm-toolchain-pins.test.cjs` checks that.

- **A pnpm upgrade needs a preparatory change on `v3`.** Playwright CI runs its composite actions from `v3`, also for other branches.
- Alpine images install with `--ignore-scripts` and then run pnpm's own `install.js`. Without it, starting pnpm from a child process fails with `ENOEXEC`.
- **Biome** formats and lints code. **Prettier** formats Markdown, YAML and `playwright/`. **ESLint** covers only the Next.js rules. Formatting, types, syncpack and Gitleaks block a pull request; Biome lint and Knip do not.

### TypeScript configuration

Choose the module setting by who resolves the imports at runtime:

| Role                                   | Settings                                                                               |
| -------------------------------------- | -------------------------------------------------------------------------------------- |
| Next.js app, or source for a bundler   | `moduleResolution: Bundler`, `noEmit` for source-only packages                         |
| Emitted Node app or library            | `module: NodeNext`, `types: ["node"]`                                                  |
| Node-only scripts                      | `module: NodeNext`, `noEmit`                                                           |
| Check-only config over an emitting one | `noEmit`, `declaration: false`, `declarationMap: false`, and its own `tsBuildInfoFile` |

- A green `check` can hide a broken build that lost its Node types. Run the emitting build after config changes ([solution](./solutions/build-error/emitting-tsconfig-loses-node-types.md)).
- Under `NodeNext`, JSON imports need `with { type: 'json' }`.
- The workspace uses no project references. Use `incremental` only where outputs and build state stay together.

## Git hooks

Pre-commit runs a secret scan and `check:all`; pre-push runs `build`. `util/run-git-hook.mjs` runs them inside the devcontainer, so **the environment must be running before you commit**. Hooks never start it.

- Changes that contain only Markdown under `docs/`, `project/` or `.agents/skills/` use lighter checks on the host.
- Changes to root files, `.github/`, `.devcontainer/`, `.husky/`, `util/`, `playwright/` or `packages/next-config/` also run contract tests on the host. Those need the root tooling: `pnpm --filter @klicker-uzh/monorepo install --frozen-lockfile --ignore-scripts`.
- That install skips husky, and Git then silently runs no hooks. Run `node util/run-git-hook.mjs install` once per worktree.
- `KLICKER_GIT_HOOK_RUNTIME=host` uses a complete native installation instead.

## Failure signatures

| Error                                                                 | Cause                                        | Fix                                                               |
| --------------------------------------------------------------------- | -------------------------------------------- | ----------------------------------------------------------------- |
| `run-p: command not found` in pre-commit                              | `node_modules` is missing                    | `pnpm install`                                                    |
| `ERR_PNPM_ABORTED_REMOVE_MODULES_DIR_NO_TTY`                          | `node_modules` comes from another pnpm major | `pnpm install --config.confirmModulesPurge=false`                 |
| `ERR_PNPM_LOCKFILE_CONFIG_MISMATCH`                                   | A wrong pnpm rewrote the lockfile            | `git checkout pnpm-lock.yaml`, then install with pnpm 12          |
| `port is already allocated`                                           | Another stack uses the port                  | `lsof -nP -iTCP:5432 -sTCP:LISTEN`, then stop that stack          |
| About 19 packages fail `check` in a fresh clone                       | Generated files are missing                  | `pnpm run build` once                                             |
| A page or API route that exists returns an HTML 404                   | Stale Next.js route state                    | `devrouter ensure .`                                              |
| An app serves HTML in a worktree but nothing reacts to clicks         | The host is missing from `allowedDevOrigins` | Check the `**.localhost` entry in `packages/next-config/index.js` |
| Manage assistant returns 500 with `OPENAI_API_KEY is required`        | The devcontainer sets no key                 | Set any non-empty value for `apps/chat`; local LiteLLM accepts it |
| `process.env.X` is `undefined` in an app although the shell prints it | Turborepo strips variables it does not know  | Add it to `globalEnv` in `turbo.json`                             |

## Agent addendum

- **Do not start dev servers without being asked.** Skills that need a running app say so and clean up afterwards.
- Verify in the browser with `npx agent-browser`, never bare `agent-browser`, which conflicts with Volta.
- **Every variable without the `NEXT_PUBLIC_` prefix that an app needs through Turbo must be in `globalEnv`.** This includes values from `devcontainer.env` and build-time values in Docker images. Check with `pnpm exec turbo run dev --filter=<pkg> --dry=json | jq '.globalCacheInputs.environmentVariables.specified.env'`.
- Persistent Turbo dev tasks need `"cache": false`, or Turbo replays old `EADDRINUSE` logs while nothing is listening.
- Chatbot evaluation is split. Judges and launchers live in `klicker-uzh-catalyst` under `evaluation/`; targets and corpora live in `apps/chat/`. See [Evaluating prompts and models](./chat-models-and-credits.md#evaluating-prompts-and-models).
