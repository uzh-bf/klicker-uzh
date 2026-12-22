---
type: Solution
title: 'One-shot Rollup builds need --forceExit'
description: Stop concurrent Turbo builds from leaving a Rollup process alive after it has written its output.
module: build-tooling
date: 2026-10-20
problem_type: build_error
severity: high
symptoms:
  - 'A rollup -c build prints "created dist" and then never exits'
  - 'devcontainer post-create stalls in the Turbo package build and the dev servers never start'
  - 'The hung rollup process holds about 1,250 fs.watch and 125 fs.watchFile handles'
root_cause: 'TypeScript watch-program close() does not cancel a pending program update, which then recreates the file watchers'
tags:
  - rollup
  - typescript
  - turbo
  - devcontainer
---

# One-shot Rollup builds need `--forceExit`

## Key points

- **Symptom:** `rollup -c` prints `created dist` and never exits. A new devcontainer then never starts its dev servers.
- **Cause:** a timer in TypeScript's watch program fires after the program was closed and opens new file watchers.
- **Fix:** every one-shot `rollup -c` script passes `--forceExit`. Watch scripts stay as they are.
- It is a race, so different packages hang in different runs.
- Keep the flag until a TypeScript or plugin release fixes the timer.

## Problem

`.devcontainer/post-create.sh` stalled during the Turbo build. Grading, Knowledge Graph or Export had written their output and then waited forever, and Turbo waited for them. Each hung process held about 1,250 `FSEventWrap` and 125 `StatWatcher` handles (`process.getActiveResourcesInfo()`). A healthy build holds none.

Redirecting the output does not help. Running the builds one after another only makes the race rarer, because Knowledge Graph and Export watch their own output folder.

## Cause

`@rollup/plugin-typescript` runs a watch program even for a single build and closes it in `buildEnd`. A changed file schedules an update 250 ms later. `close()` does not cancel that timer. If a file changes shortly before `buildEnd`, the update runs afterwards and registers watchers that nothing closes. Parallel builds write into watched folders all the time.

To reproduce it, build a copy of Grading while touching `src/index.ts` every 20 ms.

Upstream: [microsoft/TypeScript#64450](https://github.com/microsoft/TypeScript/issues/64450) and [rollup/plugins#2025](https://github.com/rollup/plugins/pull/2025).

## Prevention

Add `--forceExit` to every new one-shot Rollup script that uses the TypeScript plugin.
