---
type: Solution
title: 'Hatchet workers crash when the watcher runs in the same process'
description: Keep watch protocols outside Hatchet worker threads by compiling with Rollup and supervising plain Node with nodemon.
module: hatchet-workers
date: 2026-07-19
problem_type: runtime_error
severity: high
symptoms:
  - 'Workers connect to Hatchet, then exit before processing jobs.'
  - 'TypeError: this.logger[message.type] is not a function'
  - "Failed running 'src/index.ts'. Waiting for file changes before restarting..."
root_cause: In-process TypeScript and Node watch protocols send non-Hatchet messages through the SDK heartbeat worker-thread channel.
tags:
  - hatchet
  - worker-threads
  - tsx
  - nodemon
  - devcontainer
---

# Hatchet workers crash when the watcher runs in the same process

## Key points

- **Symptom:** a worker connects to Hatchet and then crashes with `this.logger[message.type] is not a function`.
- **Cause:** `tsx --watch` and `node --watch` send their own messages into the thread that Hatchet uses for its heartbeat.
- **Fix:** Rollup compiles the worker, and nodemon restarts a plain `node` process.
- Do not add loaders or built-in watchers to the worker scripts.
- A successful connection is no proof. The worker must survive longer than the four-second heartbeat.

## Problem

Both local workers logged `Connection established using LISTEN_STRATEGY_V2` and crashed directly afterwards. The stack looked healthy, but no quiz responses or scheduled jobs were processed.

Clearing `process.execArgv` in the app does not help, because the watcher changes how threads are started.

## Solution

Compiling, watching and running are separate processes. The heartbeat thread then receives only Hatchet's own messages. The scripts are in `apps/hatchet-worker-general/package.json` and `apps/hatchet-worker-response-processor/package.json`.

## Prevention

After a change to these scripts, check that both worker processes are still alive after several heartbeats.
