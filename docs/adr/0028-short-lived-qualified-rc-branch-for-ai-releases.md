---
type: Decision Record
title: 'AI releases ship from a short-lived qualified RC branch with a clean-schema gate'
description: Superseded plan to release AI features from a short-lived release-candidate branch.
---

# 28. AI releases ship from a short-lived qualified RC branch with a clean-schema gate

## Key points

- **Superseded by [ADR 0051](./0051-ai-releases-tag-v3-ai-with-deploy-parity.md) and never put into practice.** Releases are tagged on `v3-ai`.
- Two of its rules still apply: every schema in a release must be ready for production, and faulty migrations are repaired by a new migration.
- The branch, the staging reset and the merge hold described below do not exist.

## Status

Accepted — 2026-08-29. Superseded by [ADR-0051](./0051-ai-releases-tag-v3-ai-with-deploy-parity.md) — 2026-10-08.

## Context

`v3` is the production mainline and ships alphas continuously. `v3-ai` has
accumulated a large body of AI work, including exploratory migrations that
shared staging has already applied. `STG_SOURCE_BRANCH` selects the staging
candidate source; the promoter accepts only Docker-tag-safe branch names, and
the staging image workflows build only `v3` and `v3*` branches. Under the
release-ref promotion contract, that variable selects which branch publishes
candidate images while ArgoCD continues to track `stg-release`. The AI
capabilities must reach production without freezing
either line, without shipping exploratory schema, and without a database
down-migration story that PostgreSQL cannot honestly provide.

## Decision

Each AI release is cut as a short-lived release-candidate branch named
`v3.5.0-ai-rc` (pattern `v3*`, Docker-safe — both constraints are load-bearing)
from a normalized `v3-ai` commit. The `STG_SOURCE_BRANCH` repository variable
is repointed to the RC while ArgoCD keeps `targetRevision: stg-release`; the
receipt-gated controller then advances that ref to the qualified RC commit.
Shared staging is reset destructively and qualifies that exact tree. After
qualification the RC merges into `v3`, the resulting tree is tagged and
deployed dark, and feature trains continue on `v3-ai` throughout.

Three rules bound the release:

- **Ship clean or park.** Every model, enum, constraint, and migration in the
  RC tree is an accepted production shape. Feature flags gate exposure; they
  never excuse schema debt.
- **Merge hold with path-scoped equality.** From RC cut to dark deploy, `v3`
  accepts only critical production and security fixes, each forward-ported to
  the RC and `v3-ai`. Release equality is proven by an empty
  `git diff RC..merged-v3 -- apps packages` plus an audited residue list for
  deploy, workflow, and version files — not by tree-SHA identity, which
  release commits make impossible.
- **Forward-only rollback.** Application images and flags roll back; a faulty
  migration is repaired by a compensating forward migration. Database
  down-migrations are not promised and not written.

## Consequences

- Staging promotion pauses from the first migration-tail rewrite until the RC
  is promoted, and the last pre-cut staging deployment stays frozen in that
  window.
- The RC lives for roughly two weeks; a maintained automation PR back-merges
  every RC fix into `v3-ai`.
- One branch ruleset covers `v3`, `v3-ai`, and the RC. With a single code
  owner, required approvals stay at zero and always-reporting status checks
  carry the entire gate. Promotion does not commit to those branches or require
  a bypass actor; the trusted controller updates only `stg-release` after
  exact-build validation and raw-body verification of each registry digest
  recorded in the receipt.
- The pattern repeats for future AI releases until `v3-ai` retires into `v3`.
