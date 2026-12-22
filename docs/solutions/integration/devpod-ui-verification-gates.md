---
type: Solution
title: 'Keep UI verification gates independent'
description: Separate route readiness, package builds and browser prerequisites when a local UI verification fails.
module: devrouter-playwright
date: 2026-08-10
problem_type: integration
severity: medium
symptoms:
  - 'devrouter ensure timed out with SSL certificate problem: out of memory'
  - 'A reported package build failure did not reproduce in the isolated package build'
  - 'Startup reached a readiness deadline while a dependency was still compiling'
root_cause: 'Route readiness, package builds and browser prerequisites were treated as one failure.'
tags:
  - devrouter
  - playwright
  - browser-verification
  - tls
---

# Keep UI verification gates independent

## Key points

- When the whole check fails, find out which layer failed first: runtime, changed package, browser tests or manual check.
- Test the changed package alone before you trust an error from `check:all` or the root build.
- Run package commands in the container and Playwright on the host.
- Unrelated failures belong in their own change.

## Problem

A UI change was reported as blocked by a Rollup error in `@klicker-uzh/util`. That package built without errors. The real failures were in other layers: host dependency installation, the TLS certificate, unrelated packages and missing browsers.

## Solution

Check each layer on its own, in this order:

1. **Runtime:** `devrouter ensure <worktree>` for the exact checkout. Run package commands only through `devrouter exec`.
2. **Changed package:** typecheck, lint and build it alone before you read `check:all` or the root build. Report the package that really failed first.
3. **Browser tests:** run `node util/run-playwright-host.mjs` on the host, first with `--list` and the intended filter.
4. **Manual evidence:** `agent-browser` shows that a page works. It does not prove a green Playwright suite.

## Causes worth recognizing

- **`SSL certificate problem: out of memory`** from macOS `curl` means that the shared local certificate has too many host names. `curl -k` proves only that the proxy answers. Reduce the active routes or fix it in devrouter.
- **Missing packages after a host command:** pnpm on the host replaced dependencies that the container uses. The workspace now sets `verifyDepsBeforeRun: error`, so this fails instead of repairing itself. See the [host runner contract](../../../.devcontainer/README.md).
- **Readiness deadline during a cold build:** a separate prebuild does not fill the runtime's Turbo cache, because the environment is part of the cache key. Look at the build that ran and its cache hits before you extend a deadline ([PR #5764](https://github.com/uzh-bf/klicker-uzh/pull/5764)).

Fix unrelated failures in their own change. Do not widen a UI change to make an aggregate check green.
