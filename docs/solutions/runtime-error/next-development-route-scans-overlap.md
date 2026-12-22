---
type: Solution
title: 'Nested routes disappear in development'
description: Avoid the initial cross-router filter update in Pages-only development apps and detect incomplete route inventories.
module: local-development
date: 2026-09-08
problem_type: runtime_error
severity: high
symptoms:
  - Nested Pages Router routes return HTTP 404 although their source files exist.
  - The development pages manifest contains only top-level routes or is empty.
root_cause: Async Watchpack aggregation callbacks can overlap and publish an older route inventory after a newer scan.
tags: [nextjs, watchpack, playwright, local-development]
---

# Nested routes disappear in development

## Key points

- **Symptom:** nested pages return 404 in `next dev`, although the files exist. The landing page still works.
- **Cause:** two route scans of Next.js overlap, and the older one overwrites the complete list.
- **Fix:** apps with only the Pages Router set `pagesRouterOnly` in the shared [Next configuration](../../../packages/next-config/index.js).
- Remove the option from an app before you add App Router routes to it.
- This is not a corrupt cache. Deleting caches is the wrong reaction.

## Problem

In the local Manage app, the landing page loaded, but the cockpit failed with `PageNotFoundError` and `ENOENT`. Direct requests failed as well, so Playwright was not the cause. The file watcher had found all pages, but the development manifest was incomplete or empty. In one case, the PWA published 43 routes, and an older scan replaced them with none.

## Cause

Next.js 16.2.11 does not wait for its asynchronous file-change handler. The first scan pauses while it sets up the client router filter, even in apps without App Router routes. A later scan skips that step and finishes first. The first scan then continues and publishes its old list.

## Solution

Auth, Control, Manage and PWA use `pagesRouterOnly`. It switches off `experimental.clientRouterFilter` in development only. Chat and all production and test builds are unchanged.

This removes the observed trigger. It does not prevent every overlap: a later change to environment files, the TypeScript configuration or middleware can still cause one. Next.js 16.3.4 has the same handler. A patch of Next.js worked in tests but was not kept, because the configuration is easier to maintain.

## Prevention

- The [readiness check](../../../util/dev-runtime.sh) compares the dynamic routes in the source with the manifest of the running server. It covers only the selected apps.
- One good start proves nothing for an intermittent error. Test several fresh starts with nested routes and normal navigation.
- Check the setting again with every Next.js upgrade, because it is experimental.

References: [route watcher](https://github.com/vercel/next.js/blob/v16.2.11/packages/next/src/server/lib/router-utils/setup-dev-bundler.ts), [router filter](https://github.com/vercel/next.js/blob/v16.2.11/packages/next/src/lib/create-client-router-filter.ts), [using both routers](https://nextjs.org/docs/app/guides/migrating/app-router-migration#using-app-router-together-with-pages-router).
