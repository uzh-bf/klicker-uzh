---
type: Decision Record
title: Permission propagation is synchronous and serialized
description: Derived permissions are recomputed inside the changing transaction with set-based SQL, and one database-wide lock serializes permission changes.
timestamp: '2026-12-22'
tags:
  - backend
  - database
  - security
---

# 62. Permission propagation is synchronous and serialized

Status: Accepted (2026-12-22)

`Permission`, group membership, ownership and the object hierarchy are the
source of truth. `DerivedPermission` is the read model that authorization
checks use. Recomputing it object by object took so long for large courses that
sharing ran into the transaction timeout.

We recompute derived permissions with one SQL statement per object type and
hierarchy level, inside the transaction that changes the source. Grants and
revocations are both complete when the mutation returns, so a revoked user never
keeps access while background work is pending.

A permission change reads sources that another transaction may be changing, for
example the members of a group whose access is being revoked. One
transaction-level advisory lock therefore serializes all permission changes.
Mutations of sharing, ownership and groups take it as their first statement
(`lockPermissionChanges`) and read affected users afterwards. Recomputations
take it themselves for all other callers. The transactions must run at READ
COMMITTED, because a statement has to see what was committed while it waited.

## Considered options

- Propagate grants in a Hatchet worker and revocations synchronously: rejected.
  It needs durable work items, reconciliation, failure alerting and the same
  lock, and set-based SQL removed the cost it was meant to hide for everything
  except very large group shares.
- Lock per course or object: rejected. Elements and answer collections are
  shared between courses, so different roots update the same rows, and
  group changes have no single root.
- SERIALIZABLE isolation with retries: rejected. Every caller would need a retry
  loop, and long cascades would conflict repeatedly.

## Consequences

- Sharing a very large course with a large group still takes several seconds,
  because every member gets one row per object. The time is spent writing rows.
- Other permission changes wait during that time, including saves that recompute
  permissions. A waiting change fails after 15 seconds, or earlier if its own
  transaction timeout is shorter, and leaves permissions unchanged.
- Course duplication holds the lock while it copies the activities, because each
  copy recomputes permissions. Moving these recomputations to the end of the
  duplication would shorten this.
- The recomputation relies on the `ElementInstance` indexes on `elementId`,
  `elementStackId` and `elementBlockId`.
- Revisit asynchronous grants if large group shares become common enough for the
  waiting to matter.
