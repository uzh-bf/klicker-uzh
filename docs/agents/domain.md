---
type: Reference
title: 'Domain Docs'
description: Which domain documents an agent reads before working in the code, and how to use them.
---

# Domain Docs

**Use the words of `CONTEXT.md` and respect the decisions in `docs/adr/`.** This page tells engineering skills where the domain knowledge of this repository is.

## Key points

- `CONTEXT.md` at the root is the only glossary. There is no `CONTEXT-MAP.md`.
- Read the decision records and the area guide for the part you are about to change.
- Name a conflict with a decision record openly. Never override it silently.

## What to read first

| Source                      | Contains                             |
| --------------------------- | ------------------------------------ |
| `CONTEXT.md`                | The words: one shared glossary       |
| `docs/adr/`                 | The why: decisions and their reasons |
| Top-level guides in `docs/` | The what and how for one area        |

All apps and packages share one domain vocabulary, although the repository is a pnpm workspace.

If a file is missing, continue without comment. The `/domain-modeling` skill creates such files when a term or decision is settled.

## Use the glossary

Use the defined term whenever you name a domain concept, for example in a title, a hypothesis or a test name. Avoid the synonyms that the glossary rejects. If a concept is missing, check first whether the project uses another word for it. If it is a real gap, note it for `/domain-modeling`.

## Conflicts with a decision record

Say so directly and give the reason to reopen the decision:

> _Contradicts ADR 0022 (no student text in Manage), but worth reopening because…_
