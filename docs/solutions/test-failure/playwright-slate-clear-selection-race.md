---
type: Solution
title: "Clearing a rich-text field can be faster than Slate's selection"
description: Verify a bounded keyboard clear before filling another value in Slate editors.
module: playwright
date: 2026-09-08
problem_type: test_failure
severity: medium
symptoms:
  - Clearing a rich-text answer leaves Save enabled.
  - Replacing answer feedback leaves part of the previous text.
root_cause: A delete can reach Slate before its deferred selection matches the browser selection.
tags: [playwright, slate, flaky-tests]
---

# Clearing a rich-text field can be faster than Slate's selection

## Key points

- **Symptom:** a cleared answer keeps its text, so **Save** stays enabled. Or new feedback contains a part of the old text.
- **Cause:** the delete key reaches Slate before Slate has taken over the browser's selection.
- **Fix:** use `clearEditorField` from `playwright/util/fixtures/elements.ts` for every Slate field.
- `Locator.clear()` alone is not enough, and repeating the whole test hides the problem.

## Problem

Tests that create single-choice and multiple-choice questions failed from time to time ([example](https://github.com/uzh-bf/klicker-uzh/actions/runs/34257127977)). In the browser, the whole text was selected. Slate still had the cursor at the end of the text, so the delete key removed nothing. The selection was updated afterwards. Slowing down this one step reproduces the failure at once. The runners and the ports are not involved.

[Playwright's `clear`](https://playwright.dev/docs/api/class-locator#locator-clear) supports such fields, but it does not guarantee that this editor has processed the selection.

## Solution

`clearEditorField` repeats select-all and Backspace for up to five seconds, until the field contains neither `data-slate-string` nor `data-slate-void`. It also checks that the field still exists, so a missing editor does not count as empty. Repeating is safe, and a lasting failure still throws an error.

## Prevention

- Use the helper also before you fill in a new value.
- Keep the checks for the save button and the stored content. An empty editor does not prove that the form or the storage works.
- Normal text inputs keep `fill` and `clear`.
