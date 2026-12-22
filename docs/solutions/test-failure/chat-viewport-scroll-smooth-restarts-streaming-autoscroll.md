---
type: Solution
title: 'scroll-smooth makes a streamed answer scroll out of view'
description: CSS scroll-behavior turns the thread viewport's programmatic "auto" scroll into an animation that every streamed chunk restarts, so the viewport never reaches the bottom.
module: chat
date: 2026-09-16
problem_type: test_failure
severity: medium
symptoms:
  - 'The bottom-gap assertion in the streamed-answer citation test receives a large value instead of <= 1.'
  - 'The retained scroll diagnostics show scrollTop frozen while scrollHeight keeps growing.'
  - 'The bottom gap grows over the run instead of shrinking, and never reaches the tolerance.'
root_cause: 'The viewport carried CSS scroll-smooth while @assistant-ui re-issued scrollTo({behavior: "auto"}) on every content growth; CSS scroll-behavior resolves that "auto" to an animated scroll, and each streamed chunk restarted the animation from the current position.'
tags: [playwright, chat, scroll, streaming, flaky-tests, assistant-ui]
---

# `scroll-smooth` makes a streamed answer scroll out of view

## Key points

- **Symptom:** while an answer streams, the chat falls further and further behind the end of the text.
- **Cause:** with `scroll-smooth`, every automatic scroll becomes an animation, and each new chunk starts it again.
- **Fix:** the scrolling container of the chat has no `scroll-smooth`.
- `behavior: "auto"` means "use the CSS setting" and not "at once". Use `"instant"` to jump.
- Ask for smooth scrolling in the single call that needs it.

## Problem

`ThreadPrimitive.Viewport` of `@assistant-ui/react` scrolls to the end whenever the content grows, with `behavior: "auto"`. The CSS turned this into an animation. Each chunk made the content longer and restarted the animation from the current position.

The test "Citations and source cards render on a live streamed answer" in `Y-chat.spec.ts` expects a gap of at most 1 px. It measured 532 px ([run](https://github.com/uzh-bf/klicker-uzh/actions/runs/35006375990)). Real readers were left behind in the same way, so this was not only a test problem.

The recorded samples show the cause: the gap grows while the position moves in steps of 1 to 3 px, as in an animation. A small Chromium test confirms it:

| CSS                       | Largest gap while streaming | Gap at the end |
| ------------------------- | --------------------------- | -------------- |
| `scroll-behavior: smooth` | 3,823 px                    | 345 px         |
| `scroll-behavior: auto`   | 84 px                       | **0 px**       |

A longer timeout does not help, because the gap grows as long as the answer streams.

## Solution

The class was removed. Citations still scroll smoothly through their own `scrollIntoView({ behavior: 'smooth' })`. The history bar jumps at once, because it needs a settled position.

## Prevention

Do not set `scroll-behavior` on a container that a library scrolls by itself.
