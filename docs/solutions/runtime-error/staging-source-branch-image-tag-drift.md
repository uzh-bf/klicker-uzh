---
type: Solution
title: 'A synced staging application can still run the wrong images'
description: Render the branch that Argo CD tracks, and verify sync, health, images and resources separately.
module: deployment
date: 2026-08-26
problem_type: runtime_error
severity: high
symptoms:
  - 'Argo CD remained Progressing after a successful staging sync.'
  - 'Pods reported ImagePullBackOff for tags that were never built.'
  - 'The general Hatchet worker was OOMKilled at its inherited 256 MiB limit.'
root_cause: 'The chart on the new source branch kept two image tags of the old branch, and a worker exceeded its inherited memory limit.'
tags:
  - argocd
  - helm
  - staging
  - image-tags
  - oom
---

# A synced staging application can still run the wrong images

## Key points

- `Synced` in Argo CD means that manifests were applied. It does not mean that the pods run.
- Before you change the source branch, render the chart for it and check every image tag.
- After the sync, check revision, health, readiness and the running image digests separately.
- Today `global.imageTag` sets one proven commit for all first-party images.

## Problem

Staging was switched to another source branch. The sync succeeded, but two MCP Deployments requested image tags of the old branch, and the general worker ran out of memory.

Three green signals had hidden this:

- **A successful image build** does not mean that the chart selects that image. The values choose the tag.
- **A successful sync** means that manifests were applied, not that pods became ready.
- **The infrastructure preview** checked the Argo CD source, not the rendered application chart.

## Solution

Tags no longer follow the branch. The promotion controller moves `stg-release` to a commit whose images exist, and `global.imageTag` applies that commit to all first-party workloads. See [Staging promotion](../../ci-and-deployment.md#staging-promotion).

Before you change the source branch or an image selection, render the exact branch and environment, and look at every image tag. After the sync, check each layer:

1. Argo CD tracks the intended revision.
2. The application is `Synced` and then `Healthy`.
3. Every changed Deployment is ready with the expected image and resources.
4. The running `imageID` digests match the controller's receipt. A tag, even a full commit SHA, does not prove the image content.
