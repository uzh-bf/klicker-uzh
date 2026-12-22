---
type: Solution
title: "Do not keep TypeScript's incremental state in a folder that Rollup deletes"
description: Keep Prisma declaration rebuilds deterministic when Rollup deletes its output directory at build start.
module: build-tooling
date: 2026-07-19
problem_type: build_error
severity: medium
symptoms:
  - 'A second Prisma Rollup build succeeds but leaves dist without client.d.ts and index.d.ts'
  - 'The following @klicker-uzh/types build reports missing Prisma client exports and value-as-type diagnostics'
root_cause: 'TypeScript incremental state inside dist can race with Rollup deleting that same directory before declaration emission'
tags:
  - rollup
  - typescript
  - incremental
  - declarations
  - prisma
---

# Do not keep TypeScript's incremental state in a folder that Rollup deletes

## Key points

- **Symptom:** the second Prisma build succeeds, but `dist` has no `client.d.ts` and `index.d.ts`. The next package then fails with missing exports.
- **Cause:** Rollup deletes `dist` at the start, while TypeScript reads its incremental state from the same folder.
- **Fix:** `packages/prisma/tsconfig.json` uses neither `incremental` nor `tsBuildInfoFile`.
- One clean build does not show this problem. Build twice.

## Problem

After `incremental` was switched on, the production build passed. The test build directly afterwards failed in `@klicker-uzh/types`: exports such as `AppliedPointCorrection` were missing, and enums were treated as types. Prisma's `dist` contained JavaScript and `tsconfig.tsbuildinfo`, but no declarations.

Root typechecks passed as long as the declarations of an earlier build were still there.

## Cause

The `buildStart` hooks of Rollup plugins can overlap. TypeScript may read its state before the delete plugin (`packages/prisma/rollup.config.js`) removes the folder. It then believes that the declarations are current and does not write them.

## Solution

Prisma's build computes its declarations from the source every time. Turbo remains the cache around it. The evidence is in [PR #5167](https://github.com/uzh-bf/klicker-uzh/pull/5167).

## Prevention

- For packages that delete their output, run two uncached builds in a row and look at the declaration files after the second.
- Use `incremental` only when the output and the state are kept or removed together.
- Give every compiler run its own state file, as Export does for its library, CLI and check.
