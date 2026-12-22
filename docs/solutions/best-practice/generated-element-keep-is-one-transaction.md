---
type: Solution
title: 'Keep generated elements in one transaction'
description: Persist the reviewed draft and ordinary Element together so retries cannot duplicate or lose lecturer edits.
module: element-generation
date: 2026-08-29
problem_type: best_practice
severity: medium
symptoms:
  - 'The review UI must update a generated draft, accept it, and create an Element'
  - 'A network failure between separate mutations can lose edits or create duplicates'
root_cause: 'A workflow draft and an ordinary Element have different lifecycles, but Keep is one lecturer intent'
tags:
  - knowledge-base
  - element-generation
  - transactions
  - idempotency
---

# Keep generated elements in one transaction

## Key points

- One click in the UI must be one transaction on the server.
- **Keep** saves the edited draft, accepts it and creates the element together, or does nothing.
- The draft revision protects against concurrent edits. The stored element ID makes a retry safe.
- The older build-wide save exists only for drafts that were accepted before this change.

## Problem

The review screen needed three separate mutations: save the edits, accept the draft, and save all accepted drafts as elements. A lecturer sees **Keep** as one action. A lost connection between the steps could leave an accepted draft without its element, or lead to a duplicate on retry.

## Solution

The client sends the draft revision and the visible editor content together. Under the build lock, the server does the following in one transaction:

1. It checks ownership, that the build is finished, that the element type is unchanged, and that the revision is the expected one.
2. It validates the draft and creates exactly one element.
3. It updates the draft with the edited content, the `ACCEPTED` decision, `savedElementId` and the next revision.

A retry with the revision that was already used returns the linked draft and creates nothing. Any other old revision fails.

## Prevention

When one user action changes a workflow record **and** creates a lasting object, do not offer the intermediate step as the normal way to save. Keep batch repair endpoints for old data only.
