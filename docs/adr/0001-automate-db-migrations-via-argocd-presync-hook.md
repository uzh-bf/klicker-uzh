---
type: Decision Record
title: 'Automate database migrations via an ArgoCD PreSync hook'
description: Database migrations run in an ArgoCD hook from a separate image before each rollout.
---

# 1. Automate database migrations via an ArgoCD PreSync hook

- **Status:** Accepted — 2026-07-18
- **Deciders:** @rschlaefli
- **Context:** [PR #5183](https://github.com/uzh-bf/klicker-uzh/pull/5183)

## Key points

- Migrations run automatically before each rollout, as an ArgoCD `PreSync` job from a separate migrator image.
- If a migration fails, the rollout stops. The apps never start on an unmigrated database.
- The previous app version is still running during the migration, so every migration must be backward-compatible.
- After a Prisma major upgrade, run the migrator image. Building it proves nothing.
- Nothing alerts on a failed hook, and recovery is manual ([runbook](../data-and-migrations.md#recovering-a-failed-migration-hook)).

## Context

Migrations were applied by hand from a workstation before each release (`prisma:deploy:prod`). That is easy to forget, and a new backend can start before its database is migrated. Other projects on the same ArgoCD already used a PreSync job.

## Decision

`prisma migrate deploy` runs as an ArgoCD `PreSync` hook job (`deploy/charts/klicker-uzh-v3/templates/job-migrate.yaml`). It uses its own image (`packages/prisma/Dockerfile`), which CI builds together with `backend-docker`. The optional `global.imageTag` applies to the migrator and to all first-party images. The manual `prisma:deploy:prod` stays as an emergency path.

## Considered options

**Hook type: ArgoCD or Helm.** ArgoCD hooks were chosen. They have explicit ordering through sync waves and avoid Helm's double run on install and upgrade. A single ArgoCD hook annotation makes ArgoCD ignore **all** Helm hooks in the chart, so the two cannot be mixed.

**Image: separate or the backend image.** The backend image installs with `--prod --ignore-scripts` and contains neither the Prisma CLI nor the migration engine. A build stage on top of it would have the same gap. The separate image installs a pinned `prisma` with its scripts. The install must be local, because `prisma.config.ts` imports `prisma/config` from the image's own `node_modules`.

## Consequences

- **Compatibility:** destructive changes and renames are split across releases (expand and contract).
- **Tags:** without `global.imageTag`, the migrator uses `migrator.image.tag`, then the backend's tag, then the chart's app version. Staging passes the exact commit of `stg-release`. Production keeps the release tags in `deploy/env-uzh-prd/values.yaml`.
- **Proof of content:** even a tag with a full commit SHA can be overwritten in a registry. The staging controller therefore records the digest of each image, and the running `imageID` must match it.
- **Version drift:** the pinned `prisma` version must follow `packages/prisma`. The Prisma 7 upgrade (#5185) once left the migrator without a database URL, and every build and review check passed, because only a real run opens the connection.
- **Failed migrations** leave partial changes and a `P3009` marker. `migrate resolve` corrects only the bookkeeping.
- **Cleanup:** jobs stay until the next sync (`BeforeHookCreation` only). Deleting them right after success blocked the running sync (argo-cd #24187 and #27507).
- **Rollback:** a release from before this feature has no migrator image. Rolling back to one needs `migrator.enabled: false`.
- **Architecture:** since 2026-08-25, CI publishes only the ARM image. The AMD job is skipped but keeps its required status.
