---
type: Solution
title: 'The development seed is not idempotent'
description: Reset the disposable database before seeding again; a second run deletes rows and then fails halfway.
module: prisma-data
date: 2026-07-27
problem_type: best_practice
severity: medium
tags:
  - dev-seed
  - prisma
  - devcontainer
  - idempotency
---

# The development seed is not idempotent

## Key points

- Reset the database before you seed it again. A second seed deletes data and then fails halfway.
- The error is `P2002` on `Account`. Afterwards there are elements but no courses, and retries do not help.
- Seed your own fixtures after the base seed, because it deletes all elements.
- A suite that needs fixtures must check that they exist before it runs.

## Problem

`seed:raw` fails on a database that already has data, with `P2002` on `Account` (`packages/prisma-data/src/data/seedTEST.ts`). It fails **after** its delete phase. The result is a half-seeded database with elements but no courses, and every retry produces the same state.

This looks like an application bug. In one case, an evaluation suite reported seven model failures, four of them on prompt injection, because its fixtures were missing.

## Solution

Reset first. The commands are in [Seeds](../../data-and-migrations.md#seeds). Inside the devcontainer, use the `:raw` variants, because the others need Infisical.

## Prevention

- **The base seed deletes `Element` rows.** Seed your own fixtures after it. If you seed them before, the elements disappear while their owner remains, so a check that looks only for the user still passes.
- A suite that depends on fixtures must check that they exist and refuse to run without them.
