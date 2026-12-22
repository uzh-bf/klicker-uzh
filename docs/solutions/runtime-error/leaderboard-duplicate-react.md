---
type: Solution
title: 'The leaderboard crashed because of a second React version'
description: Motion peer resolution caused a production hook failure that Turbopack Playwright coverage did not detect.
module: shared-components
date: 2026-09-28
problem_type: runtime_error
severity: high
symptoms:
  - Opening a populated completed-quiz leaderboard shows the unexpected-error page.
  - Motion useReducedMotion throws when reading useState from a null dispatcher.
root_cause: Motion and Framer Motion resolved React 19.2.7 while the application renderer used React 19.2.8.
tags: [leaderboard, react, motion, pnpm, playwright, webpack]
---

# The leaderboard crashed because of a second React version

## Key points

- **Symptom:** opening a leaderboard with entries shows the error page. `useReducedMotion` finds no React dispatcher.
- **Cause:** Motion was linked to React 19.2.7, while the app used 19.2.8.
- **Fix:** update only Motion's peer resolution in [pnpm-lock.yaml](../../../pnpm-lock.yaml).
- Playwright was green because it tested a Turbopack build, while production used Webpack.
- `react-runtime.test.mjs` now fails when Motion and the app use different React copies.

## Problem

[PR #5792](https://github.com/uzh-bf/klicker-uzh/pull/5792) added Motion 13.1.1. In the lockfile, Motion and its Framer Motion dependency pointed to an older React patch version. The production assets of Manage contained both. The hook ran in the copy that rendered nothing, so its dispatcher was empty. The leaderboard data was correct.

## Solution

The lockfile now links Motion to the app's React version, and Motion itself is unchanged. A filtered `pnpm update` also rewrites unrelated entries. Keep only the Motion changes, and verify with a frozen-lockfile installation. Other packages may use older React versions, so a global deduplication is not needed.

## Why the tests were green

The [Playwright run](https://github.com/uzh-bf/klicker-uzh/actions/runs/35534095874) did open a leaderboard and saw a participant. But it used the test build with Turbopack. A successful Webpack build alone would not have helped either, because it does not render the component.

## Prevention

- [react-runtime.test.mjs](../../../packages/shared-components/test/react-runtime.test.mjs) compares the React copies of Motion, Framer Motion and React DOM, and renders the hook. It runs in the `check` script of the package.
- Playwright now uses [production builds of the frontends](../../testing.md#playwright-production-frontend-artifacts).
