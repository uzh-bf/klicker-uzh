---
type: Decision Record
title: 'Approved response examples are live mutable records'
description: An approved response example is one record that the owner can change directly.
---

# 31. Approved response examples are live mutable records

## Key points

- Approval makes an example active, and later edits by the owner apply at once.
- There is no history and no rollback. Adding one needs a migration.
- Generation never overwrites an approved example. An evaluation stores its own copy with a digest.

## Status

Accepted

## Context

Immutable revisions and separate draft and live states would provide rollback
and audit history, but they would also add lifecycle and interface complexity
before lecturers have used the workflow.

## Decision

The first version stores each approved response example as one mutable record.
Initial approval makes it available to normal chatbot runs. Later owner edits
change the live example immediately. Candidate generation never overwrites an
approved example. Consumers that require reproducibility capture the example
content and a digest in their own immutable run artifact.

## Consequences

- Lecturer corrections take effect without a second publication action.
- The first version has no example rollback or revision history.
- A later revision model will require an explicit migration if operating
  experience demonstrates the need.
