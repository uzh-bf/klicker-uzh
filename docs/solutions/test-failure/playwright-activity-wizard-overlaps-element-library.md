---
type: Solution
title: 'The activity wizard overlapped the element library'
description: Pointer interception in the activity wizard is a flex layout defect, so fix the layout instead of adding waits.
module: frontend-manage
date: 2026-08-13
problem_type: test_failure
severity: medium
symptoms:
  - 'Playwright times out clicking next-or-submit or back-activity-creation because the element-library toolbar intercepts the pointer event.'
  - 'Later assertions report missing activity rows or duplicate controls after the wizard navigation did not complete.'
root_cause: >-
  The Manage page rendered the element library with h-full below a fixed-height
  activity wizard in the same flex column, so the two regions overlapped.
tags: [playwright, frontend-manage, flex-layout, activity-wizard, ci]
---

# The activity wizard overlapped the element library

## Key points

- **Symptom:** Playwright cannot click **Next** or **Back** in the activity wizard, because another element receives the click.
- **Cause:** a layout error. The element library below the wizard claimed the full height and covered it.
- **Fix:** the wizard has its natural height and does not shrink. The library takes the remaining space with `min-h-0 flex-1`.
- An intercepted click is a layout error until proven otherwise. Do not add waits.

## Problem

Wizard and library share the question pool page. `Layout` stacks them in a flex column with a fixed height. The library used `h-full` and asked for the whole height, although the wizard already used part of it. Its toolbar (`create-question`) lay over `next-or-submit` and `back-activity-creation`. Later errors about missing activities were only consequences. This was found in [PR #5381](https://github.com/uzh-bf/klicker-uzh/pull/5381).

Longer timeouts or weaker selectors would have hidden a problem that users have as well.

## Solution

- `apps/frontend-manage/src/components/activities/ActivityCreation.tsx`: `md:h-auto` and `shrink-0`, with the existing minimum height.
- `apps/frontend-manage/src/pages/index.tsx`: `min-h-0 flex-1` for the content and the list, which scrolls inside its own area.

## Prevention

Use the same pattern whenever a part with variable height stands above a scrollable area.
