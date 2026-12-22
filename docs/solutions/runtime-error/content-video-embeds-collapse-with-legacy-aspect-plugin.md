---
type: Solution
title: 'Embedded videos collapse with the old aspect-ratio plugin'
description: Explains why the legacy Tailwind aspect-ratio plugin removed the native video utility and how the responsive embed contract is protected.
timestamp: '2026-08-29'
module: markdown
date: 2026-08-29
problem_type: runtime_error
severity: medium
symptoms:
  - 'Embedded content videos render as very wide, shallow frames on participant devices.'
  - 'The generated application CSS does not contain the aspect-video utility used by the embed wrapper.'
root_cause: 'The legacy Tailwind aspect-ratio plugin suppresses Tailwind v4 native aspect-ratio utilities in the PWA, Manage, and Control builds.'
tags:
  - tailwind
  - video-embed
  - responsive-layout
---

# Embedded videos collapse with the old aspect-ratio plugin

## Key points

- **Symptom:** embedded videos are very wide and only a few lines high.
- **Cause:** the old `@tailwindcss/aspect-ratio` plugin removes Tailwind v4's own `aspect-video` class.
- **Fix:** PWA, Manage and Control import Tailwind directly, without this plugin.
- Tests of the markup cannot see it. Measure the frame in a browser.

## Problem

The wrapper in `packages/markdown/src/VideoEmbed.tsx` gets its height from `aspect-video`, and the player fills the wrapper. With the plugin loaded, the generated CSS had no rule for that class. The wrapper had no height, so `h-full` had nothing to fill, and the browser used its small default height. YouTube and Kaltura videos were both affected.

## Solution

`globals.css` in `apps/frontend-pwa`, `apps/frontend-manage` and `apps/frontend-control` uses Tailwind's native classes. The unused dependency was removed from these apps. Auth still uses the plugin for itself.

## Prevention

- Do not load the old plugin in an app that uses Tailwind v4's aspect classes.
- Keep `playwright/tests/0-video-embed.spec.ts`. It measures the player in the Manage editor and in a mobile live quiz and expects 16:9.
