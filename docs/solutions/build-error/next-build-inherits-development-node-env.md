---
type: Solution
title: 'next build inherits development mode'
description: Production build scripts must set NODE_ENV themselves, because the devcontainer exports development.
module: chat
date: 2026-07-25
problem_type: build_error
severity: high
symptoms:
  - 'The chat production build failed while prerendering /_global-error.'
  - "The build reported TypeError: Cannot read properties of null (reading 'useContext')."
  - 'The same source worked in the running development server.'
root_cause: 'The devcontainer exported NODE_ENV=development and the package build script inherited it instead of selecting production mode.'
tags:
  - nextjs
  - turbopack
  - node-env
  - devcontainer
  - chat
---

# `next build` inherits development mode

## Key points

- **Symptom:** the production build fails on `/_global-error` with `Cannot read properties of null (reading 'useContext')`, while the dev server works.
- **Cause:** the devcontainer exports `NODE_ENV=development`, and `next build` inherits it.
- **Fix:** every production build script sets `NODE_ENV=production` itself.
- The error points at React providers, but the code there is fine.

## Problem

The chat build failed while Next.js prerendered its generated `/_global-error` page. It also printed React key warnings for generated head metadata. The app has no `global-error.tsx` of its own, and the same code ran in the development server.

Looking at the error page, the translation provider or the metadata leads nowhere. They are only the place where the failure shows.

## Solution

`apps/chat/package.json` runs `cross-env NODE_ENV=production next build --turbopack`, and the root build follows the same rule ([PR #5197](https://github.com/uzh-bf/klicker-uzh/pull/5197)).

`NODE_ENV` decides which React and framework code is loaded during prerendering. Setting it in the script makes the result independent of the shell.

## Prevention

Run package builds inside the devcontainer, where inherited development variables reproduce this kind of failure. Before you call a framework upgrade ready, require the build in CI.
