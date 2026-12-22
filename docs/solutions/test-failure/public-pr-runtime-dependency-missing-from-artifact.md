---
type: Solution
title: 'New runtime packages must reach the Playwright jobs of public PRs'
description: Diagnose and prevent all-shard startup failures when candidate code imports a workspace package that the trusted v3 Playwright action does not transfer.
module: playwright-ci
date: 2026-09-03
problem_type: test_failure
severity: medium
symptoms:
  - 'Every Playwright shard failed before running a test'
  - 'The shared build job passed while backend startup raised ERR_MODULE_NOT_FOUND'
  - 'The missing workspace package had built successfully but was absent from the downloaded artifact'
root_cause: 'Candidate code added a runtime workspace dependency, but public PR jobs packaged artifacts with the trusted v3 composite action, which did not transfer that package.'
tags:
  - playwright
  - github-actions
  - public-pr
  - artifacts
  - rollup
  - workspace-dependencies
---

# New runtime packages must reach the Playwright jobs of public PRs

## Key points

- **Symptom:** the build succeeds, but every Playwright shard fails at startup with `ERR_MODULE_NOT_FOUND` for a workspace package.
- **Cause:** the test jobs receive only the folders that the action on `v3` lists. The new package is not on that list.
- **Fix:** bundle the package into the service's own `dist`, which is already transferred.
- Changing the action in the pull request has no effect. GitHub runs the version from `v3`.

## Problem

In [PR #5693](https://github.com/uzh-bf/klicker-uzh/pull/5693), the backend began to import `@klicker-uzh/feature-flags/node` at runtime. The package was built, but the downloaded artifact did not contain `packages/feature-flags/dist`. The upload stays green when a folder is missing from the list.

For security, public pull requests use the trusted actions from `v3` (`.github/workflows/public-pr-playwright-shards.yml`, `.github/actions/playwright-build/action.yml`).

## Solution

`apps/backend-docker/rollup.config.js` bundles the feature-flag adapter and its GrowthBook code. All other dependencies stay external. The production image benefits in the same way.

Check the production and the test build. The backend's entry file must contain `NodeFeatureFlagClient` and `GrowthBookClient`, and it must not import `@klicker-uzh/feature-flags`, `@growthbook/growthbook` or `dom-mutator`.

## Prevention

- Before you add a workspace import to a service, find out whether CI transfers that package or expects it in the bundle.
- If a new folder really must be transferred, change the action on `v3` first.
- When all shards fail before the first test, read the first service error and look into the artifact. Selectors and timeouts are not the cause.
