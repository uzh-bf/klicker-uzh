---
type: Reference
title: 'Architecture Decision Records'
description: When to write a decision record, how to number it, and how to find one.
---

# Architecture Decision Records

**These records say why the code is as it is.** The [guides](../) say what exists and how it works, and they link here for the reasons.

## Key points

- Write a record only when a decision is hard to reverse, surprising without context, **and** the result of a real trade-off. All three must hold.
- Every record starts with its key points: the decision, the main reason, and what follows from it today.
- Never turn an old decision into a new one. Write a new record and mark the old one as superseded.
- Find a record by listing this directory. There is no index.

## Format

- One decision per file, named `NNNN-kebab-slug.md`.
- Title, status, `## Key points` (three to five bullets), then context and decision. Add considered options and consequences only when they help a later reader.
- Correcting the wording or adding a note about the current state is fine. Changing what was decided is not.

## Numbering

Take the next free number after checking this directory **and** `docs/adr/` in open pull requests. Numbers are never reassigned, because other records cite them. Some numbers are therefore used twice, and some are missing. Where a number is ambiguous, cite the filename.
