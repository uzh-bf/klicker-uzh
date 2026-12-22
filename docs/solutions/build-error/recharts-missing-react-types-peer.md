---
type: Solution
title: 'Recharts 2 does not declare its React types'
description: Repair the isolated pnpm type graph instead of weakening compiler checks or application code.
module: dependency-management
date: 2026-07-19
problem_type: build_error
severity: medium
symptoms:
  - 'React package checks fail with TS2607 and TS2786 in Recharts legacy class declarations'
  - 'The failure appears after regenerating the lockfile for the merged React 19 dependency graph'
root_cause: "recharts@2.15.3 imports React declarations but does not declare @types/react, so pnpm's isolated virtual package lacks the required type edge"
tags:
  - pnpm
  - recharts
  - react-types
  - typescript
  - lockfile
---

# Recharts 2 does not declare its React types

## Key points

- **Symptom:** React packages fail with `TS2607` and `TS2786` inside the Recharts declarations after the lockfile was regenerated.
- **Cause:** `recharts@2.15.3` imports React types but does not declare `@types/react`, so pnpm does not link them.
- **Fix:** a `packageExtensions` entry in `pnpm-workspace.yaml` adds the missing peer.
- Do not weaken compiler checks or change application code for a missing dependency link.

## Problem

`@uzh-bf/design-system@4.1.6` uses `recharts@2.15.3`. Before the React 19 update, hoisting made the React types visible to Recharts by accident. The new dependency graph removed that accident.

TypeScript 5.6 showed the same errors, so the TypeScript 6 upgrade was not the cause. Reinstalling the same graph did not help either.

## Solution

```yaml
packageExtensions:
  'recharts@2.15.3':
    peerDependencies:
      '@types/react': '*'
```

Regenerate the lockfile and verify with a clean installation. Check that `@types/react` is linked in the virtual package of Recharts, then run the full typecheck and the production builds. The change came with [PR #5167](https://github.com/uzh-bf/klicker-uzh/pull/5167).

## Prevention

After you rebase one dependency upgrade onto another, regenerate from a clean tree and check all consumers. When types disappear, compare the package's declared peers with its links in the old and new installation first.
