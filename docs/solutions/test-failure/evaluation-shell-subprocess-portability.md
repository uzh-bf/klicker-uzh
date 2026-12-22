---
type: Solution
title: 'A portability test must also control its subprocesses'
description: A test run with Bash 3.2 can still start its subprocesses with another Bash from PATH.
module: evaluation
date: 2026-09-08
problem_type: test_failure
severity: medium
symptoms:
  - 'Evaluation launcher fails with an unbound array on macOS Bash 3.2.'
root_cause: The test parent used Bash 3.2 while launcher subprocesses selected Homebrew Bash through PATH.
tags: [evaluation, bash, portability, testing]
---

# A portability test must also control its subprocesses

## Key points

- **Symptom:** the test passes under Bash 3.2, but the launcher fails on macOS with an unbound array.
- **Cause:** the test ran in Bash 3.2, but the launcher it started used a newer Bash from `PATH`.
- **Fix:** the test puts a link to its own `$BASH` first in the `PATH` of every subprocess.
- In Bash 3.2, an empty array counts as unbound under `set -u`.

## Problem

`/bin/bash evaluation/tests/test-klicker-eval-wrapper.sh` succeeded on macOS. The launcher starts with `#!/usr/bin/env bash` and therefore ran in Homebrew's Bash. The test had never checked the launcher under the old version.

## Solution

The launcher expands arrays only if they have entries. The test's stubs check variables in a way that Bash 3.2 supports.

The launcher and its test now live in `klicker-uzh-catalyst`.

## Prevention

Run the test with `/bin/bash` on macOS and with Bash on Linux. Keep the separate test with the real framework (`evaluation/tests/test-klicker-eval-integration.py`), because stubs cannot prove that the runner works.
