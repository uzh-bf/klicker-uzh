---
type: Decision Record
title: Klicker reserves and settles graph cost
description: Enforce semester and per-build monetary limits without storing billing details.
timestamp: '2026-08-10'
tags:
  - backend
  - knowledge-base
---

# 13. Klicker reserves and settles graph cost

Status: Accepted (2026-08-10)

## Key points

- Before a graph build starts, Klicker reserves its estimated maximum cost. Afterwards it books the measured cost and releases the rest.
- The limit applies per lecturer and semester, in integer minor units. A build that exceeds it is rejected.
- Failed builds cost the lecturer nothing. A successful build whose sources changed in the meantime is charged but not published. The provider's measured usage is kept for diagnosis.
- Question and flashcard generation uses the same quota with fixed prices. An attempt that may have reached the provider is never sent again.
- Billing details stay outside this ledger.

## Context and decision

Klicker owns a non-sensitive monetary quota for each lecturer and semester,
stored as a currency plus integer minor units. Before graph dispatch, Klicker
atomically reserves a conservative estimated maximum and rejects work that
would exceed either the remaining semester quota or the per-build maximum.
Catalyst reports actual metered cost against the graph build id; Klicker uses
that id as the settlement key, records the actual amount idempotently, and
releases the unused reservation.

Reservation prevents concurrent builds from overspending a shared quota while
settlement avoids charging every build at its worst-case estimate. The cost
calculation version and provider usage evidence must remain auditable because
model pricing can change. Billing-account details are not part of this ledger;
the beta maintains that sensitive association externally for UZH-issued keys,
while BYOK lecturers are billed by their own provider. Quota controls apply to
both paths.

Failed graph builds release their reservation and consume no lecturer quota,
even when the provider reports partial usage. The build's `actualCostMinorUnits`
is the user quota charge; its `meteredCost` and token counters retain provider
usage for diagnostics. A late provider success rejected as stale is a failed
build under the same rule. This policy does not automatically refund historical
settlements or resolve holds with ambiguous provider evidence.

Graph-derived Klicker-element generation uses the same owner-semester quota.
Each initial question or flashcard provider dispatch and every flashcard retry
has an append-only spend row keyed by its durable dispatch UUID. The beta uses a
versioned fixed price for each dispatch class: reserve before dispatch, validate
deterministic coordinates, claim immediately before the external call, settle
after accepted or exactly recovered provider work, and never redispatch a claimed
attempt. A claim is released only before provider contact or after its recovery
grace expires and an exact provider lookup proves that no matching run exists.
Review and publication events are state transitions on the same generation build
and do not create additional spend.

A revision request for one generated question runs as a one-slot child build and
spends one `ELEMENT_REVISION` dispatch. Its price is the question price divided
by the requested count of the parent build, rounded up (`ceil(build price /
requested count)`), so revising a slot never costs more than generating it.
