---
type: Solution
title: 'Repeat production seeds must validate prior state'
description: Check the exact record that a follow-up production seed extends, and bind the dry run to the payload.
module: prisma-data
date: 2026-07-16
problem_type: best_practice
severity: high
tags:
  - production-seed
  - prisma
  - leaderboard
  - dry-run
  - replay-safety
---

# Repeat production seeds must validate prior state

## Key points

- A follow-up seed must check the exact record that it extends, and stop if that record is missing.
- An active participation is no proof that earlier points exist.
- The write refuses to start if the payload or the database changed after the dry run.

## Context

A follow-up seed for course points first used an active `Participation` as proof of membership. That is wrong in both directions: a participant can deactivate or lose the participation and still hold points from the earlier seed.

## Guidance

- **Check the record you are going to change.** A seed that adds points to an earlier award requires the existing leaderboard entry and fails without it. Creating the missing entry could hide a wrong participant or an incomplete first run.
- Match external identifiers exactly. Report participation anomalies as warnings.
- Let the dry run save the state before the change and a hash of the payload. The write refuses to start if either has changed, and checks the state again inside the transaction.
- A later dry run must not overwrite a changed snapshot. The dump after the write is the receipt of a completed run.

For a first enrollment, participation can still be the right requirement. Choose the check by the state that the seed claims already exists.

`packages/prisma-data/src/data/seedCourseAwards.ts` applies this pattern; see [Production batch seeds](../../data-and-migrations.md#production-batch-seeds). The first implementation is in [PR #5180](https://github.com/uzh-bf/klicker-uzh/pull/5180).
