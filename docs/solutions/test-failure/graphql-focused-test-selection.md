---
type: Solution
title: 'Select single GraphQL tests without --'
description: Keep filename filters effective and database cleanup confined to disposable task fixtures.
module: graphql
date: 2026-09-05
problem_type: test_failure
severity: medium
symptoms:
  - 'A focused GraphQL test command selected unrelated suites.'
root_cause: 'An extra argument separator reached Vitest and prevented the intended filename filtering.'
tags: [vitest, pnpm, test-isolation]
---

# Select single GraphQL tests without `--`

## Key points

- **Symptom:** a command for one GraphQL test file runs the whole suite.
- **Cause:** pnpm 11 passes an extra `--` on to Vitest, which then ignores the file names.
- **Fix:** write the file names directly after the script name.
- This is also a data risk, because several suites delete database content without a filter.

## Solution

List the selection first, then run it. Both commands belong in the devcontainer:

```sh
pnpm --filter @klicker-uzh/graphql exec vitest list --filesOnly test/elementGenerationLease.test.ts
pnpm --filter @klicker-uzh/graphql test test/elementGenerationLease.test.ts
```

Database suites need a [disposable database](../../testing.md#disposable-database-boundary). Do not use `test:local` instead. It starts and stops its own containers and does not fit parallel workspaces.

## Prevention

Check the selection again after an update of Vitest or pnpm. The relevant files are the [package scripts](../../../packages/graphql/package.json) and the [cleanup helper](../../../packages/graphql/test/helpers.ts).
