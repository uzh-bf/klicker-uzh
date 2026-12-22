---
type: Solution
title: 'The emitting build loses @types/node while the check stays green'
description: A mid-merge install-state inconsistency broke Node ambient types in the emitting build only; explicit types plus a forced install fixed it, and baseUrl was not the cause.
module: typescript
date: 2026-08-03
problem_type: build_error
severity: medium
symptoms:
  - 'The emitting build stops resolving Node globals (TS2591 Cannot find name process, TS2503 Cannot find namespace NodeJS) after a large merge with tsconfig cleanup'
  - 'pnpm run check still passes for the same package, so the failure only appears in the emitting build'
root_cause: 'A workspace install left inconsistent by incremental pnpm add operations during the merge — the same state that made an undeclared transitive dependency unresolvable elsewhere — not the removal of the deprecated baseUrl, which a post-merge reproduction cleared'
tags:
  - typescript
  - tsconfig
  - node-types
  - pnpm
  - mcp
---

# The emitting build loses `@types/node` while the check stays green

## Key points

- **Symptom:** `build` fails with TS2591 or TS2503 on Node globals, but `check` passes for the same package.
- **Cause:** an inconsistent pnpm installation after several `pnpm add` runs during a merge.
- **Fix:** `pnpm install --force`. The packages also declare `types: ["node"]` now.
- Restoring `baseUrl` is never the fix. It was blamed first and proven innocent.
- After a change to TypeScript resolution or dependencies, run the build and not only the check.

## Problem

The TypeScript 6 merge in PR #5109 removed the deprecated `baseUrl` from `apps/mcp-lecturer` and `apps/mcp-student`. Directly afterwards, their emitting builds no longer found `process`, `NodeJS` or `node:*` modules, although `@types/node` was declared.

The check passed because its configuration includes `vitest.config.ts`, and Vitest's types bring in the Node types. When a check is green and the build is red, compare the `include` lists of both configurations first.

## Cause

With a healthy installation, the build passes without `types` and without `baseUrl`, as in the other Node packages. TypeScript finds `@types/node` in the package's own `node_modules`. The merge had left the pnpm links inconsistent, so nothing was found there. The same state made `assistant-stream` unresolvable for Turbopack.

## Solution

1. `pnpm install --force` rebuilds the links. This fixes the cause.
2. `types: ["node"]` in the `tsconfig.json` of both apps makes the dependency explicit. A broken installation now fails with a clear error.

The same merge needed `with { type: 'json' }` for the JSON import in `apps/mcp-student/src/graphqlClient.ts`, because `module: NodeNext` requires it.

## Prevention

- Run `pnpm --filter <pkg> build` after changing resolution settings. A green check proves nothing for a package with its own build configuration.
- After a series of `pnpm add` or `remove` during a merge, run `pnpm install --force` once before you trust a build.
- For path mappings without `baseUrl`, see [Frontend conventions](../../frontend-conventions.md#nextjs-tooling).
