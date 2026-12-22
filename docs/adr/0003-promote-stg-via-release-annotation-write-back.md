---
type: Decision Record
title: 'Promote to staging by writing the built commit into a release annotation'
description: Superseded mechanism that rolled out staging by committing a release annotation.
---

# 3. Promote to staging by writing the built commit into a release annotation

- **Status:** Superseded — 2026-09-04, by the `stg-release` ref controller described below
- **Deciders:** @rschlaefli
- **Context:** [PR #5183](https://github.com/uzh-bf/klicker-uzh/pull/5183), [PR #5303](https://github.com/uzh-bf/klicker-uzh/pull/5303)

## Key points

- **Superseded.** Staging no longer uses annotations or promotion pull requests. A controller moves the `stg-release` ref to a commit whose builds, tests and image digests are proven.
- The original problem: a floating image tag gives ArgoCD nothing to compare, so new images were built but never started.
- The lesson that remains: a rollout must name an exact commit, and only a digest proves what is inside an image.
- Current behavior is described in [Staging promotion](../ci-and-deployment.md#staging-promotion).

## Current mechanism

A controller from the default branch reacts to finished workflow runs. Before it writes, it checks the workflow definitions, the successful runs for the exact commit, and the registry digest of each image, which it computes itself from the raw manifest. It records everything in a receipt with a checksum.

- **Only forward:** the ref can be created or fast-forwarded. The write names the expected old value, so a concurrent change makes it fail. Equal and older candidates do nothing.
- **After the push,** it reads the ref back and records `verified`, `mismatch` or `uncertain`. The last two fail the run after the receipt is written.
- **Trust:** it executes only code from its own workflow commit. Candidate code, metadata and manifests are data.
- **Permissions:** it reads with `GITHUB_TOKEN` and pushes with `STG_PROMOTE_TOKEN`, without a fallback.
- **Switches:** automatic writes need `STG_RELEASE_PROMOTION_ENABLED=true`. Manual runs are dry runs unless `confirm_ref_update=stg-release` is given.

ArgoCD resolves `stg-release` to a commit and passes it to Helm as `global.imageTag`. Production is not affected and keeps its release tags.

## Original context

Staging pulled a floating tag of the branch in `STG_SOURCE_BRANCH`. A new build left the manifests unchanged, so ArgoCD saw no difference and the image waited until somebody restarted the pods. Staging is the first place where merged work runs, and PR #5303 was a regression that stayed unnoticed there for this reason. The migration hook of [ADR 0001](./0001-automate-db-migrations-via-argocd-presync-hook.md) had the same problem.

## Original decision

A workflow wrote the short commit SHA into the `rollout.klicker.uzh.ch/release` annotation of every workload, in a pull request that merged itself into the source branch. It ran only after **all** staging image builds of that commit had succeeded. The changed pod template caused a real sync: migrations first, then the pods.

## Considered options

- **Direct push instead of a pull request:** rejected, because a pull request allowed verification on protected and unprotected branches.
- **One combined build workflow:** rejected in favor of `workflow_run`, where the last finished build triggers the promotion.
- **`yq` instead of `sed`:** rejected, because it reformats comments and quotes in the values file. SHA values had to be quoted, since a SHA of only digits becomes a number.
- **ArgoCD Image Updater:** rejected, because it adds a cluster component and write access for one environment.
- **Calling the ArgoCD API from CI:** rejected, because it needs cluster credentials and network access in CI.

## Why it was replaced

- Every promotion created a second commit on the source branch and made other pull requests out of date.
- The annotation recorded which commit **triggered** the rollout, not which image content was running. Two merges in short succession could start newer images under an older SHA.
- It depended on two repository settings that nothing checked.
- A failed build of an image that staging does not even deploy blocked the rollout.
