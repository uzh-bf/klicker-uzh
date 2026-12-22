---
type: Solution
title: 'Test the exact OpenCodeReview tool call before a review'
description: Require a real tool call through the same model, configuration and transport as the review, and never read zero activity as a clean result.
module: ci-final-review
date: 2026-08-29
problem_type: integration
severity: high
symptoms:
  - 'ocr llm test passed, but every review item failed immediately.'
  - 'The review produced zero findings, tokens and tool calls.'
root_cause: 'The text-only preflight did not use tools, and ocr review reads a different configuration file than ocr llm test.'
tags:
  - open-code-review
  - moat
  - github-actions
  - llm-tools
  - final-review
---

# Test the exact OpenCodeReview tool call before a review

## Key points

- A review with zero tokens, tool calls and findings has failed. It is never a clean result.
- `ocr llm test` proves little, because it sends plain text and reads another configuration file than the review.
- The preflight must make a real tool call with the same model, configuration and transport.
- Check out the trusted code with its full history and without sparse checkout.

## Problem

`ocr llm test` succeeded, and then every file in the review failed within milliseconds with HTTP 404. The preflight had sent plain text, while the review sends function tools. `ocr review` also ignores `OCR_CONFIG_PATH` and reads the default configuration of the current user.

## Solution

[final-ai-review.js](../../../.github/scripts/final-ai-review.js) sends one fixed, public request with the same model and tool shape as the review. It passes only when the model calls the named function with the exact arguments. **Zero model activity is a producer failure, never a clean review.**

Current models, triggers and commands are described in [AI review routing](../../ci-and-deployment.md#ai-review-routing) and [OCR runtime](../../ocr-runtime.md).

## Rules that came out of this

**Configuration and keys**

- Write the configuration to the user's default path with mode 0600, and remove it after the review.
- Do not set `llm.url` in it. A saved URL wins over `OCR_LLM_URL` and bypasses the [adapter](../../../.github/scripts/ocr-mistral-adapter.cjs). Each attempt passes its fresh loopback URL through the environment.
- OCR gets only a random local token. The provider key stays with the adapter.
- Keep these jobs on fresh hosted runners. A persistent runner needs another design for isolation and cleanup.

**Git objects**

- Check out the trusted policy with `fetch-depth: 0`, without `filter` and without `sparse-checkout`. A sparse checkout omits blobs. OCR then tries to fetch them after the credentials are gone and fails before the first model call.
- Candidate code stays in Git objects. It is never checked out or executed.
- For the lowest layer of a stack, compare with the merge base. With an advanced base, unrelated changes appear as reversals.

**Replayed conversations**

- OCR can compress a conversation and drop the reasoning while it keeps the tool call. The adapter then matches on the conversation key, the text and the complete tool calls. A tool-call ID alone is not enough with parallel workers. Ambiguous matches fail.

**Status jobs**

- All jobs that write the review status share one concurrency group with `cancel-in-progress: false` and `queue: max`. Without the queue setting, GitHub cancels an older waiting job, and the check stays failed.

**Upgrades**

- Test the pinned binary against a fake endpoint whenever the OCR version or the request changes. That proves the request format. Only a hosted run proves the model's behavior.
