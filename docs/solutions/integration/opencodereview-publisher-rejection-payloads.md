---
type: Solution
title: 'Preserve rejected OpenCodeReview results'
description: Keep only the exact public JSON that the trusted publisher rejected, so that the parser failure can be diagnosed offline.
module: ci-final-review
date: 2026-08-30
problem_type: integration
severity: medium
symptoms:
  - 'OpenCodeReview completed, but the trusted publisher rejected a finding.'
  - 'The rejected result disappeared with the hosted runner.'
root_cause: 'Publisher failures happened after the producer diagnostics and kept no copy of the JSON that failed validation.'
tags:
  - open-code-review
  - github-actions
  - workflow-artifacts
  - final-review
---

# Preserve rejected OpenCodeReview results

## Key points

- When the publisher rejects a review result, CI keeps the exact JSON for one day, and the check stays red.
- These files are public. Never add logs, credentials or configuration to them.
- Read the rejected text before you change the parser. A repeated paid review only repeats the error.
- A review that crashes earlier has no result file. Check version drift and the timeouts.

## Problem

Findings contain free text, while the publisher requires exact markers for confidence, autofix and lines. In [PR #5593](https://github.com/uzh-bf/klicker-uzh/pull/5593), a completed review failed with `Finding 1 has an invalid confidence score`. Nothing was kept, and a repeated paid review only repeated the error.

## Solution

When validation or publishing fails, [check-ocr-final-review.yml](../../../.github/workflows/check-ocr-final-review.yml) uploads the exact result JSON files of that step and keeps them for one day. The status stays failed.

- **Treat these artifacts as public.** The repository is public, so only public pull-request input may enter them.
- Never add stderr, credentials, configuration, manifests or wildcard folders.
- Use the file to diagnose the parser offline. Do not publish from it, and do not read it as a clean review.
- Do not relax the parser before you have seen the text that failed.

## A process failure is a different case

If `ocr review` exits before it writes findings, there is no rejected result. The workflow then records the stage, exit code, output sizes and a fixed error category. It never prints stderr, which can contain provider details.

Two causes to check:

- **Version drift:** the npm launcher updates itself in the background, even for `ocr version`. A pinned installation does not prevent that. Every job sets `OCR_NO_UPDATE=1` and checks the version before each attempt.
- **Timeouts at several layers:** the HTTP request, the task and the transport each have a deadline. Raising the job limit alone changes nothing. A test that replaces `fetch` skips the transport; use a slow real socket.

When you test shell functions that rely on `set -e`, call them directly. Inside an `if` condition, `set -e` has no effect and the test passes wrongly.
