---
type: Solution
title: 'A release can leave the model registry rules on v3 behind'
description: Align the shared model-registry policy on v3 when a promotion releases images with a newer policy.
module: chat-model-registry
date: 2026-10-11
problem_type: test_failure
severity: medium
symptoms:
  - 'Model registry parity fails during test collection after image promotion.'
  - 'Deployed registry accepts multiple BASE entries while the control-source validator rejects them.'
root_cause: An image-only promotion advanced released images without advancing the control branch's shared registry policy.
tags: [registry, promotion, configuration, parity]
---

# A release can leave the model registry rules on `v3` behind

## Key points

- **Symptom:** after an image promotion, the registry parity test on `v3` fails before any test runs.
- **Cause:** the promotion changed only image tags. The new images follow newer registry rules than the code on `v3`.
- **Fix:** bring the shared rules and the built-in entries on `v3` to the released version, and nothing else.
- A red check on `v3` does not mean that production is broken, and healthy pods do not mean that the check is green.

## Problem

`v3` holds the deployment files, and the images come from `v3-ai` ([ADR 0051](../../adr/0051-ai-releases-tag-v3-ai-with-deploy-parity.md)). The [alpha.86 promotion](https://github.com/uzh-bf/klicker-uzh/pull/6464) released images that accept GPT-6 Luna as the base model and several `BASE` entries. The code on `v3` still demanded GPT-5.6 Luna as the only one and rejected the deployed registry.

These reactions are wrong:

- Running the same test again.
- Changing the deployed models to fit the old rules. That would undo the release.
- Merging all of `v3-ai` for this repair.

## Solution

Update `packages/util/src/chatModelRegistry.ts`, the built-in fallback entries of both services, and [ADR 0020](../../adr/0020-two-tier-chatbot-approval.md) on `v3`. Leave the deployed configuration as it is.

## Prevention

- When a release changes the registry rules, check `apps/chat/test/modelRegistryParity.test.ts` on `v3` as part of the promotion. It compares the results of both services, including the deployed registries.
- Tests for credits use their own invented prices, so that a price change does not break them.
