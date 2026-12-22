---
type: Solution
title: 'Shared translations lose their provider in production'
description: Different pnpm peer instances of next-intl give the app and shared components separate React contexts.
module: frontend
concept: shared translation context
created: 2026-09-09
updated: 2026-09-09
date: 2026-09-09
problem_type: runtime_error
severity: high
symptoms:
  - 'Account creation returns HTTP 500 during production server rendering.'
  - 'Shared useTranslations cannot find NextIntlClientProvider despite the app provider.'
root_cause: Different pnpm peer instances cause Webpack to bundle shared translations while externalizing the app provider.
tags: [nextjs, next-intl, pnpm, webpack, ssr]
---

# Shared translations lose their provider in production

## Key points

- **Symptom:** a page with a shared component returns 500 and reports a missing `NextIntlClientProvider`, although `_app` provides it.
- **Cause:** pnpm installed `next-intl` twice with different peers, so the app and the shared package have separate React contexts.
- **Fix:** the root and [i18n](../../../packages/i18n/package.json) manifests declare the same Babel, Next.js and React versions.
- Equal version numbers are not enough. Both must resolve to the same **file**.
- Test builds with Turbopack do not show this. Use the Webpack production build.

## Problem

Creating a participant account failed during server rendering. Manage and the Assessment PWA had the same weakness. A Next.js data request still succeeded, so it does not prove that the full page renders.

## Cause

Webpack leaves a dependency outside the bundle only if the package and the app resolve it to the same file. With two installed copies, it bundled the shared hook and left the app's provider outside. The copies differed because some packages had an optional Babel peer and others did not, and i18n used an older Next.js.

## Solution

The [root manifest](../../../package.json) declares Babel, and i18n declares the matching Next.js and React development versions. An unused translation hook in `DebouncedUsernameField` was also removed. Removing only that hook would have hidden the problem on one page.

Adding Babel only to the shared packages worked in a pruned installation and failed in the full workspace. Bundler aliases were not needed.

## Prevention

Run the check in the workspace **and** after the pruned Docker installation:

```sh
node util/test-intl-resolution.mjs frontend-pwa
```

It compares the paths of `next-intl`, `use-intl` and React ([script](../../../util/test-intl-resolution.mjs)). Also render a page that really uses a shared translation with the production bundler.
