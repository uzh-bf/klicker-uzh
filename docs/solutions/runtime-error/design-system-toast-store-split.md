---
type: Solution
title: 'Toasts from a workspace package vanish in a production build'
description: Two installed copies of the design system hold separate toast stores in production builds only.
module: frontend
concept: shared toast store
created: 2026-09-22
updated: 2026-09-22
date: 2026-09-22
problem_type: runtime_error
severity: high
symptoms:
  - 'Toasts raised from a workspace package never appear in a built app while the same code works in development.'
  - 'A Playwright case asserting on a toast passes locally and fails in CI with the toast element never found.'
root_cause: A peer-context split installs two copies of the design system, and its built bundle inlines sonner, so the package and the app hold separate toast stores.
tags: [pnpm, uzh-bf-design-system, sonner, turbopack, nextjs, exports]
---

# Toasts from a workspace package vanish in a production build

## Key points

- **Symptom:** toasts raised in a workspace package never appear in a built app. There is no error, and development works.
- **Cause:** two installed copies of the design system. In a production build, each has its own toast store.
- **Fix:** align the peer dependency that splits them, here `postcss`, in the overrides of [pnpm-workspace.yaml](../../../pnpm-workspace.yaml).
- A dev server or a screenshot of it proves nothing here. Build the app.
- Check inside the devcontainer. An incomplete `node_modules` on the host can look healthy.

## Problem

`packages/kb-management` calls `toast()` from `@uzh-bf/design-system`, and `apps/frontend-manage` shows the toasts with `<Toaster>`. A Playwright test passed locally and failed in CI, where the app is built. **No** toast of the package appeared there, not even from unrelated components. That pointed to the package and away from the change under test.

## Cause

Two things come together:

1. **Different files per mode.** In development, the design system resolves to `src/`, which imports the one installed `sonner`. In production, it resolves to `dist/`, which contains its own copy of `sonner`.
2. **Two copies.** The frontends declare a newer `postcss` than the version that the packages inherit from Next.js. `postcss` is a peer of the design system, so pnpm installs the design system twice.

In production, the package therefore writes into a store that the app never shows. The [translation context split](next-intl-shared-context-split.md) has the same shape.

## Solution

```yaml
'postcss@>=8.0.0 <8.5.26': 8.5.26
```

Prefer this over an alias in one app's bundler. The override helps every consumer, and an alias only one.

`apps/chat` still has its own copy, because it pins `tw-animate-css` to another version. It uses no package that raises toasts, so this is harmless. Merge copies only when a split separates a stateful module from its consumer.

## Verification

Both paths must be the same, and the search must find **one** file:

```sh
readlink -f apps/frontend-manage/node_modules/@uzh-bf/design-system
readlink -f packages/kb-management/node_modules/@uzh-bf/design-system

NODE_ENV=test turbo run build:test --filter=@klicker-uzh/frontend-manage
grep -rl dismissedToasts apps/frontend-manage/.next/static/chunks
```

This proves that one store exists. Only the browser test proves that the toast appears. A lockfile change like this has wide effects, so run the build and the check for the whole workspace.
