---
type: Solution
title: 'noEmit does not switch off inherited declaration checks'
description: Keep declaration analysis explicit when a no-output check extends an emitting TypeScript config.
module: typescript
date: 2026-07-19
problem_type: build_error
severity: low
symptoms:
  - 'A check-only tsconfig with noEmit still reports TS2883 declaration portability diagnostics'
  - 'Removing declaration overrides from the GraphQL check config produces 33 diagnostics'
root_cause: 'noEmit prevents output but does not disable declaration analysis inherited from an emitting base config'
tags:
  - typescript
  - declarations
  - tsconfig
  - typecheck
---

# `noEmit` does not switch off inherited declaration checks

## Key points

- **Symptom:** a check that writes no files still reports `TS2883` about declarations.
- **Cause:** `noEmit` only stops the output. The inherited `declaration: true` still runs its analysis.
- **Fix:** set `declaration`, `declarationMap` and `noEmit` together in the check configuration.
- Do not weaken the emitting configuration. The real build should keep showing these errors.

## Problem

While the check configurations were simplified, their overrides were replaced with only `noEmit: true`. The GraphQL check then reported 33 `TS2883` errors, although the source had not changed. TypeScript still analyzed whether every inferred public type can be named in a declaration file. Setting `composite: false` does not change that.

## Solution

```json
{
  "compilerOptions": {
    "declaration": false,
    "declarationMap": false,
    "noEmit": true
  }
}
```

Examples are `packages/graphql/tsconfig.check.json` and `packages/prisma/tsconfig.check.json`. The background is in [PR #5167](https://github.com/uzh-bf/klicker-uzh/pull/5167).

## Prevention

When a check configuration extends an emitting one, look at the resolved options (`tsc --showConfig`). Run the check after the generated dependencies exist, and run the declaration build as a separate step.
