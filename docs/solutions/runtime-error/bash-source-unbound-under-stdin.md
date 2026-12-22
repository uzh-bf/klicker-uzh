---
type: Solution
title: '${BASH_SOURCE[0]} is unset when a script comes from stdin'
description: Default BASH_SOURCE in entrypoint guards so that scripts also run through bash -s with set -u.
module: ci
date: 2026-08-29
problem_type: runtime_error
severity: low
symptoms:
  - 'bash: line 427: BASH_SOURCE[0]: unbound variable'
  - 'A script that works via direct invocation fails when streamed over SSH with bash -s'
root_cause: 'With set -u, ${BASH_SOURCE[0]} is unset when Bash reads the script from stdin, so the standard main-entrypoint guard crashes instead of comparing against $0.'
tags:
  - bash
  - set-u
  - stdin
  - github-actions-runners
---

# `${BASH_SOURCE[0]}` is unset when a script comes from stdin

## Key points

- **Symptom:** `BASH_SOURCE[0]: unbound variable`, but only when the script is streamed with `bash -s`.
- **Cause:** a script read from stdin has no source file, and `set -u` makes the missing value an error.
- **Fix:** write the entrypoint guard as `[[ "${BASH_SOURCE[0]:-$0}" == "$0" ]]`.
- Running `bash script.sh` never shows the problem. Test the way the script is really started.

## Problem

The runner controller sends `reconcile-hetzner-arm64-runner-host.sh` to the hosts with `ssh ... 'bash -s -- --check'`. It stopped on every host before the validation, so all remote administration commands were blocked. Nothing was changed on the hosts. The hosts and the transfer were fine, since the checksum had been verified twice.

## Solution

The guard uses `$0` as the default value ([script](../../../util/reconcile-hetzner-arm64-runner-host.sh), [PR #5655](https://github.com/uzh-bf/klicker-uzh/pull/5655)).

## Prevention

`util/reconcile-hetzner-arm64-runner-host.test.sh` now runs `bash -s -- --help < script` and checks the usage text. Do the same for every script that is streamed.
