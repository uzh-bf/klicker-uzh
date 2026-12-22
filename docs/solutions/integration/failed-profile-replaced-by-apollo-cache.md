---
type: Solution
title: 'A failed identity query must not recover from cached data'
description: Use a purpose-scoped no-cache query when identity gates a feature, because other Apollo queries can replace a failed result.
module: frontend-manage
date: 2026-09-06
problem_type: integration
severity: medium
symptoms:
  - AI navigation appeared after its identity query failed.
root_cause: Shared Apollo profile data could replace a failed cache-and-network query result.
tags: [apollo, growthbook, identity, feature-entitlement]
---

# A failed identity query must not recover from cached data

## Key points

- **Symptom:** the AI navigation appears although the identity query behind it failed.
- **Cause:** other queries fill the shared Apollo cache, and `cache-and-network` replaces the failed result with their data.
- **Fix:** a query that decides access to a feature has its own operation and uses `no-cache`.
- Missing, loading and failed identity all mean "not available".
- The backend checks access on its own. This bug affected only what was shown.

## Problem

Manage loads the user before it asks for the AI capability. In a test where the profile request failed, the navigation still appeared. Checking `loading` and `error` was not enough, because a later cache update from another query changed the result. A test that looks only at the first error misses this.

## Solution

[ManageFeatureFlagProvider](../../../apps/frontend-manage/src/components/featureFlags/ManageFeatureFlagProvider.tsx) uses [its own profile operation](../../../packages/graphql/src/graphql/ops/QManageFeatureFlagProfile.graphql) with `no-cache`. It reads identity, role, Catalyst and the AI approval. The existing profile operation did not contain `aiFeaturesEnabled` and was left unchanged. The capability query keeps its own retry and cache settings.

## Prevention

The [browser test](../../../playwright/tests/Y-ai-beta-availability.spec.ts) lets only this one operation fail and keeps all other profile requests real, so that they fill the cache. It then requires that the navigation stays hidden and that no capability request is sent. It also covers denial, temporary failure and recovery.
