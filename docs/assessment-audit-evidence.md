---
type: Architecture
title: Assessment Audit Evidence
description: Assessment evidence contract, PostgreSQL outbox, append-only Azure delivery, verification, and operator export.
timestamp: '2026-09-28'
tags:
  - audit
  - assessment
  - backend
  - prisma
---

# Assessment Audit Evidence

The assessment audit system records durable evidence about assessment state
changes and submission processing. Its binding product and operational decisions
live in the [approved design](../project/2026-08-04-assessment-audit-logging-design.md).
The link-only media policy below supersedes the image-capture requirements in
that historical design. The delivery order lives in the
[Stack 1 implementation plan](../project/2026-08-10-assessment-audit-stack-1-implementation-plan.md).

## Current implementation boundary

Staging audit configuration lives in `deploy/env-uzh-stg/values.yaml` under
`assessmentAudit`. The chart renders the endpoint, rollout,
environment, and dedicated worker role/metrics settings into ConfigMaps; these
settings do not require duplicate Infisical entries or ExternalSecret mappings.
Existing worker Secrets still supply database, Redis, and Hatchet credentials.
The dispatcher uses the `stg-audit-dispatcher` service account in `stg-klicker`.
The backend no longer requires an audit Blob identity, and the media-policy
deployment is removed. Previously provisioned Blob identities and retained
blobs are not deleted by this application change.
Staging uses `rollout: all`: once audit is enabled,
all assessment live quizzes are eligible for coverage activation.
The endpoints select the provisioned `stgklickerevidenceaohwr` storage account.
Staging sets `enabled: true` for assessment testing. Before syncing this revision,
verify the application images and migrations; enabled configuration is not proof
of successful evidence delivery. Monitoring remains a separate deployment gate.
The dedicated audit dispatcher resolves its image tag like the other chart
workloads: the release-wide `global.imageTag` override takes precedence over
`assessmentAudit.worker.image.tag`. A render fails when neither is set.
Staging commits the mutable `v3-audit` tag with `pullPolicy: Always`, which
the staging ArgoCD revision override replaces.
Updating a mutable image tag does not itself restart an existing pod.

The backend and both Hatchet worker images must copy `packages/audit/dist` into
their final runtime stages. Installing workspace production dependencies alone
only provides the package metadata/link, not its compiled entry point.

The producer layer includes lifecycle/session, permission, correction, bulk,
course-copy activation, baseline-reservation, and export-integrity hardening.
Course copies are activated after the enclosing transaction commits. Tests
cross-check the launch producer registry against its actual source locations,
including bulk operations in `activities.ts`. These are wiring checks, not a
substitute for behavioral integration tests. Verify the submission layer and
staging evidence delivery before relying on audit coverage; the baseline layer alone is
not a deployable complete assessment-audit feature.

`@klicker-uzh/audit` now contains the Layer 1 contract, Layer 2 evidence-store
path, Layer 3 baseline primitives, the Layer 4 lecturer/system producer
boundary, and Layer 5 Hatchet submission materialization. It validates and
canonicalizes envelopes, persists exact bytes in a transactional PostgreSQL outbox, dispatches
leased rows through a provider-neutral append-sink, and implements Azure Table,
owner-CLI and immutable-manifest adapters. GraphQL owns assessment
snapshot mapping, two-phase activation, rollout accounting, automatic
`all`-mode creation coverage, atomic reopening, start-time readiness, and typed
lecturer/system producer orchestration. Assessment scheduling, scheduled
publication (with the scheduling lecturer retained as `initiatedBy`),
unpublishing, cancellation, block activation/closure, and standalone quiz
name/settings mutations use the same transactional producer boundary. The
dedicated deployments remain dormant by default until their Pulumi-provisioned
staging identities and endpoints are supplied. Periodic event sealing is available
through a separate opt-in worker; retention deletion remains future work.

The older Hatchet `create-audit-log-entry` workflow and its current call sites
have been removed. Historical database or migration artifacts named `AuditLog`
are not the evidence store and must not be presented as providing the
guarantees described here.

## Data flow

```text
authoritative mutation ── same Prisma transaction ─┐
Hatchet command ── response processor transaction ─┤
                                                   │
                                                   ▼
                                  AssessmentAuditOutboxEvent
                                  (exact canonical JSON text)
                                                     │
                                           lease-based claim
                                                     │
                              dispatcher + append-sink adapter
                                                     │
                                                     ▼
                             Azure Table append-only evidence

assessment snapshot (including public image URLs) → verify snapshot again
                                                │
                                                └─ scope + root/parts + outbox
                                                   in one Prisma transaction
```

The transactional lane uses `runInAuditTransaction`, which owns the Prisma
transaction callback and supplies an opaque audit capability beside the normal
transaction client. `emitAuditEvents` accepts only that capability; passing the
full Prisma client is rejected both by TypeScript and at runtime. The capability
cannot be created by callers. `recordStandaloneAuditEvents` is restricted to
standard, server-observed facts that have no business mutation to commit with;
critical or authoritative evidence must share the business transaction.

Hatchet submission materialization remains a separate emission lane, but it
ultimately writes the same event contract and outbox. A later browser-observed
lane must add its event names to the same registry together with its producer.

## Participant submission materialization

The PWA creates one UUID `submissionId` for each submit action and reuses it for
its bounded network/Hatchet-unavailable retry. The assessment response API
validates that ID together with the existing correlation JWT and Participant
session, records `receivedAt`, stamps `transportAttemptedAt` immediately before
the existing `response-received:assessment` push, and acknowledges only after
Hatchet returns an event ID. A failed push returns `503`; it never reports a
successful submission. Before the push it reads one assessment-Redis marker,
`lq:<quiz>:i:<instance>:participants` keyed by `<execution>:<participantId>`,
which the response processor writes once it persists or classifies a
participant's answer. A different `submissionId` there gets an immediate `208`
`response_recorded_before`, while a resend of the same submission continues.
The lookup is advisory and fails open; the processor's unique response key
remains the durable duplicate guard. No raw answer, correlation token, cookie,
or transport error is written to application logs.

The response processor keys all submission evidence on `submissionId` alone.
Operation IDs, terminal-stage, duplicate, and failure lookups, and recovery use
no Hatchet event ID, so a Hatchet retry and a PWA resend of the same submission
produce the same evidence identity. New envelopes omit `hatchetEventId`; the
optional field stays in the contract so stored events still verify. Once the
quiz is confirmed as covered, the processor checks that the server-stamped
`submissionId` Hatchet metadata matches the command and otherwise records a
metadata-only quarantine. Deliberately uncovered quizzes retain their existing
processing path without an audit-only dependency. For covered assessments it
records server acceptance and validation before terminal completion. Rejection
and duplicate evidence use an audit-only transaction; response creation,
persisted evidence, and scored evidence use one Prisma transaction. A transient
failure remains retryable and is followed by append-only recovery evidence when
processing later reaches a terminal outcome.

PostgreSQL response persistence precedes the existing Redis/Hatchet live-result
aggregation. A retry with the same `submissionId` therefore resumes this
post-commit work both inside and outside audit coverage; it does not classify
the already-persisted response as a new duplicate. The processor writes an
`accepted` state with `HSETNX` in the existing per-instance `votes` hash and
publishes the aggregation event on every same-command replay. The aggregation
worker atomically applies all result and leaderboard increments together with
the state transition to `aggregated`. Repeated events and a lost Redis command
acknowledgement observe `aggregated` and become no-ops. These Redis states are
operational idempotency markers, not audit evidence or a second source of
authority.

`LiveQuizResponse.submissionId` is an optional unique UUID. Existing and
non-assessment responses remain valid with `NULL`; an assessment response stores
the stable ID so a retry or resend of the same submission can be distinguished
from a genuinely different duplicate response. After a lost HTTP response, a
resend creates another Hatchet command with the same submission ID; it replays
the existing evidence and creates no second authoritative response. The
Response API does not detect reuse of a submission ID. The processor does: a
command whose answer or scope differs from the evidence already bound to its
`submissionId` fails without retry and records a metadata-only
`AUDIT_DELIVERY_QUARANTINED` event with reason `SUBMISSION_ID_ANSWER_MISMATCH`
or `SUBMISSION_ID_SCOPE_MISMATCH` instead of a second outcome. When no evidence
is bound yet but a stored response with that ID differs, the command receives
the terminal rejection `SUBMISSION_ID_SCOPE_MISMATCH`.

Every transaction that checks and records a terminal outcome first takes a
PostgreSQL transaction advisory lock on the `submissionId`, so concurrent
deliveries of one submission decide their outcomes one at a time. A delivery
that finds a recorded `SUBMISSION_REJECTED` fails with
`SUBMISSION_PREVIOUSLY_REJECTED` and records nothing more. One exception keeps
an on-time answer: when a later-received resend was rejected first for a
time-based reason (`SUBMISSION_AFTER_BLOCK_CLOSE`,
`SUBMISSION_BLOCK_EXECUTION_CHANGED`, or `SUBMISSION_LIFECYCLE_CHANGED`), an
earlier-received delivery of the same submission may still persist. That applies only when every recorded terminal is
such a time-based rejection with a later envelope `receivedAt`. The trail then
holds both events, and `SUBMISSION_PERSISTED` is the outcome. Its envelope
`receivedAt` shows the on-time receipt; acceptance and validation evidence may
carry the resend's later receipt because they are recorded once per submission.
The rule covers only the direction where the earlier receipt is the valid one.

## Contract and identity

Owner exports cross-check the retention index against the independent locator
and event-root inventories. Missing retention rows therefore produce explicit verification
failures instead of silently disappearing from an export. The locator lookup
filters by quiz and optional epoch, but Azure must scan non-key properties;
this additional read cost applies to owner exports and sealing. Immutable manifest
versions independently record sealed event membership, so even simultaneous loss
of all Table inventories is detected for sealed events. Events lost before their
first seal remain outside this guarantee.
Missing rows are classified by their provider 404 response, while other read
errors remain verification failures. A participant scope must match exactly,
including the absence of a participant UUID on shared evidence.

Playwright build artifacts must include `packages/audit/dist`: both Hatchet
workers import the package at runtime. The build and shard actions are loaded
from trusted `v3`, so this artifact-list change must reach that trusted branch
before hosted stack checks can exercise the updated workers.

`packages/audit/src/contract/event-registry.ts:EVENT_REGISTRY` is the single
registry for stable event names and their emission path, evidence class,
criticality, allowed recorder, and runtime payload schema. It registers only
events that a production source records; a later stack layer adds its event
names, payload schemas, and trusted producer path together.

`createCanonicalAuditEvent` derives registry-owned metadata, including the
payload schema version, instead of trusting the producer to supply it. Every
event uses an explicit, normalized payload allowlist; raw Prisma records and
arbitrary JSON blobs are not contract values. Strict Zod schemas reject unknown
fields, and a second guard rejects secret-bearing field names such as tokens,
cookies, authorization headers, and passwords. String values are not
pattern-matched: they are participant or lecturer content, and URL fields are
query-free by schema. Participant evidence retains the stable participant UUID; it does not
copy participant profile data into the evidence contract.

Payload schemas are retained and dispatched by `(eventType,
payloadSchemaVersion)`, so a future schema version can be added without making
retained version-1 evidence unverifiable. Entity events also fail closed when
their canonical scope, target ID, or before/after snapshot identities disagree.
Course changes use the assigned or removed course as their required canonical
course scope; block and ElementInstance events require their applicable block,
instance, and source-element scope dimensions.

The allowlists use Klicker's real assessment identifiers and values: blocks,
ElementInstances, and LiveQuiz responses use integer IDs; assessment, course,
participant, user, baseline, and submission identities use UUIDs. Effective
element content and scoring are explicit per element type, including selection
collections and case-study structure. Public image links remain in that content;
no image bytes, MIME metadata, image fingerprints, or separate image history are
recorded. Historical version-1 media payload schemas remain readable for retained
evidence.

Canonicalization follows RFC 8785/JCS through the pinned `canonicalize` package.
Dates are normalized to millisecond UTC strings, selected answer option IDs are
sorted and deduplicated, and non-JSON or non-finite values fail closed. The
outbox stores canonical JSON as PostgreSQL `TEXT`, not `JSONB`, because JSONB
may rewrite the byte representation.

The stable idempotency tuple is:

```text
["klicker-assessment-audit", 1, eventType, liveQuizId,
 lifecycleEpoch, producerOperationId]
```

Its SHA-256 digest is the idempotency key, and UUIDv5 over the same tuple is the
event ID. Repeating the same operation with exactly the same canonical bytes is
idempotent; reusing an identity with different evidence is a conflict and rolls
back the transaction.

Evidence classes are deliberately different claims:

- `AUTHORITATIVE`: committed Klicker business state.
- `SERVER_OBSERVED`: what Klicker or Hatchet observed at a server boundary.
- `CLIENT_OBSERVED` and `ADMINISTRATIVE` remain in the storage enums for
  client-reported facts and evidence-owner actions; no registered event uses
  them yet.

None of these classes proves a person's unobservable intent.

## Lecturer and system producers

Covered LiveQuiz configuration, block, instance, source-element, lifecycle,
eligibility, effective lecturer-permission, point-correction, report, and reset
effects now emit typed evidence. Each authoritative event is constructed from
an explicit normalized before/after snapshot inside the same Prisma transaction
as its business write. Uncovered quizzes keep their prior behavior; once a
scope is covered, invalid or conflicting evidence aborts the business
transaction.

Image links are retained verbatim in effective element content during activation
and instance refresh, including links in explanations and answer options. Audit
does not fetch the target, inspect MIME types, fingerprint bytes, copy images,
or detect changes behind an unchanged URL. Link edits remain ordinary element
content changes. Missing or modified images cannot block audit activation or
refresh; no media-specific limitation or capture/replacement event is emitted.

Assessment runtime-session events describe the execution session of a LiveQuiz,
using its UUID as `sessionId`. They are not participant browser/focus sessions
and therefore have no participant scope. Scheduled publication and timed block
closure use a `SYSTEM` actor; the scheduling lecturer is retained as
`initiatedBy` when the task input has that identity.

Participant eligibility evidence is based on the existence of the course
`Participation`, the same rule that grants assessment access, and stores only
the stable participant UUID. `Participation.isActive` is the leaderboard opt-in
and never changes eligibility: baselines list every participation, and joining
the leaderboard emits an eligibility event only when it creates the
participation, while leaving it emits none. Invitation auto-acceptance and the
semester-start invitation import's accepted-invitation repair paths record
eligibility when they create the participation; all reuse the same
transactional acceptance helper. Lecturer access evidence is computed
from effective `DerivedPermission` state before and after recomputation.
Changing a direct or group permission that leaves the effective assessment
permission unchanged emits no assessment evidence.

Point corrections record the exact response/scoring snapshot before and after
the correction. Multi-response corrections add one bulk root, deterministic
per-response outcomes, and a completed root in the same all-or-nothing
transaction. Resetting a completed assessment groups every response by stable
participant UUID, hashes the sorted pre-reset response snapshots, emits one
`ASSESSMENT_PARTICIPANT_RESET` event per affected participant in the old
lifecycle epoch, and only then deletes the responses and opens the new epoch.

The launch contract intentionally contains no placeholder administration or
runtime-session events. Klicker currently has no independent response
edit/delete, score recompute, participant-response removal, ElementInstance
hard-delete, or running-session forced-termination mutation. A future operation
must introduce its event name, payload schema, producer, durability point, and
test together.

## PostgreSQL foundation

`packages/prisma/src/prisma/schema/assessmentAudit.prisma` owns three models:

- `AssessmentAuditScope` records sticky coverage, baseline identity, lifecycle
  epoch, and the completion/cancellation/deletion retention anchor.
- `AssessmentAuditRolloutInventory` accounts durably for every LiveQuiz seen by
  a rollout scan, including terminal exclusions and stable failure reasons.
- `AssessmentAuditOutboxEvent` stores the exact canonical envelope, hashes,
  query dimensions, delivery state, retry count, and lease metadata.

The models intentionally contain scalar UUIDs and no Prisma relations or
foreign keys to `LiveQuiz`, `Course`, `User`, or `Participant`. Evidence and
rollout accounting therefore survive deletion of mutable business data.
Database checks protect coverage/baseline consistency, retention anchors,
canonical byte length, lowercase hashes, timestamps, retry counts, and every
valid outbox delivery-state shape.

## Assessment activation and rollout

Audit coverage is sticky per `(liveQuizId, lifecycleEpoch)`. Activation first
loads and canonicalizes an explicit assessment snapshot, including the public
image URLs in its content, and then opens a second database transaction. That
transaction reloads the snapshot, rejects any
concurrent change, and atomically writes the scope, baseline root and parts,
activation event, and rollout-inventory outcome. That transaction first locks
the `LiveQuiz` row and moves the scope out of `ACTIVATING` with a conditional
update, so of two concurrent activations exactly one records its baseline.
Exact retries are idempotent; different evidence for an already activated scope
fails closed.

Activation reserves the lifecycle scope as `ACTIVATING` before building its
baseline. Baseline failures transition that reservation to `FAILED`; an
interrupted process leaves a durable `ACTIVATING` marker for reconciliation.
The marker is never treated as covered evidence, and monitoring evaluates only
the latest lifecycle per quiz so a repaired retry clears the active failure
signal.

The baseline includes effective quiz configuration, ordered blocks and element
instances, effective element content and scoring, the UUIDs of every course
participant, and effective permissions. Image links live in the content itself; new baselines
have zero separate media-reference or external-media limitation parts. The baseline
does not copy participant profiles, PINs, or other authentication material.
Baseline parts are independently hashed, and the root commits to each part key
and full canonical-part hash. Snapshot comparison uses that incremental root
aggregate rather than canonicalizing the complete assessment as one object.

Rollout modes are `disabled` and `all`. A scan receives an operator-supplied stable scan ID,
creates `PENDING` inventory before activation work, records terminal quizzes as
excluded, and records every success or stable failure. Rerunning the same scan
resumes pending entries and preserves already-recorded failures instead of
hiding or duplicating a gap. Discovery skips quizzes whose latest scope is
already `COVERED` or `EXCLUDED_TERMINAL` and reports them as
`ALREADY_SETTLED`, so a new scan never re-baselines or fails them. The owner CLI supports dry-run discovery and
explicit quiz IDs; apply mode refuses to run without a scan ID. In `all` mode,
newly created assessment quizzes are automatically selected for activation.
Creation is teaching-available: an activation failure does not undo the quiz,
but the failed gap is durably recorded for a later repair scan.

Edits made while a quiz is outside assessment mode produce no evidence.
Disabling assessment mode for a covered quiz that has been scheduled or started
is therefore rejected and rolls back. A covered draft may leave assessment
mode, which records `ASSESSMENT_MODE_CHANGED`; when it re-enters in `all` mode,
activation starts a new lifecycle epoch with a fresh `CREATION` baseline of its
current state instead of continuing the old epoch.

Starting an assessment remains teaching-available and emits a stable warning if
the latest lifecycle epoch is not covered. Reopening is stricter because it
creates a new evidence lifecycle: the snapshot is prepared first, then the business
reset, incremented lifecycle epoch, new baseline, and activation evidence commit
in one transaction. If that preparation or commit fails, reopening is blocked
without partially resetting the quiz.

Outbox workers claim with `FOR UPDATE SKIP LOCKED`, a two-minute recoverable
lease, at most 100 events, and an 8 MiB canonical-byte target per claim. The
first oversized event is still claimable so it cannot block the queue. The
state path is `PENDING` → `LEASED` →
`DELIVERED_UNSEALED` → `SEALED`, with retry release or quarantine before delivery.
Sealing does not delete the outbox rows.

## Periodic sealing

`sealAssessmentAudit` runs every five minutes on the dedicated `sealer` worker.
For each retained assessment scope it point-reads only the events whose outbox
row is `DELIVERED_UNSEALED`, verifies their canonical bytes and required
indexes, and conditionally creates batches of at most 100 event IDs, event
hashes, and canonical hashes. Its Table reads therefore scale with the unsealed
backlog, not with the assessment's history: already sealed events were verified
when they were sealed, and the owner export re-verifies the complete history. Each lifecycle has a contiguous
sequence with a previous-manifest hash. Late events join a later batch regardless
of their original `recordedAt`. Each run creates at most ten batches per quiz;
a backlog therefore takes multiple runs. Each batch selects the lifecycle
containing the oldest remaining event, then its oldest 100 events. A nonzero
deferred count fails the Hatchet run visibly until the queue drains. This replaces the historical daily
manifest proposal for the currently implemented event store.

Only events whose outbox row is `DELIVERED_UNSEALED` can enter a manifest. The
dispatcher writes Table rows before it marks a row delivered, so evidence of
`PENDING` or `LEASED` rows may be incomplete: those events are left for a later
run, reported as `awaitingDeliveryCount`, and are not read. A verification
failure of any delivered event still fails the assessment. Every retained scope is visited on each run so
that listing renews manifest retention; a scope without sealable rows skips the
Table read. PostgreSQL is also an independent checkpoint for manifest loss: an
event marked `SEALED` that no listed manifest contains fails the run. The task
runs with a Hatchet concurrency limit of one; a tick that finds a run still
active is cancelled, so manifest chains are never extended concurrently by
scheduled runs.

The immutable manifest is the durable retry checkpoint at
`audit-manifests/manifest/v1/<quiz>/<epoch>/<12-digit-sequence>.json`.
Concurrent workers use create-only writes at the same next sequence and verify
the winning batch. After exact-version byte/hash/MIME/policy readback and a fresh
Table verification of that batch's members, the sealer changes the matching `DELIVERED_UNSEALED` rows
of a batch to `SEALED` in one transaction, setting one `sealedAt`. A manifest
member whose row is missing, differs, or is in any other state aborts that
transition instead of being skipped. A crash before that transition is recovered
on the next run: a still-unsealed event listed by an existing manifest is checked
against that manifest entry and marked `SEALED`. Manifest scope and duplicate
membership are checked across every listed member on each run. PostgreSQL
state is operational bookkeeping, never the export's proof of immutability.

Exports enumerate **all blob versions** under the quiz prefix, verify locked
unexpired retention, canonical hashes and chain continuity, then compare every
manifest member with Table evidence. This detects disappearance even when all
Table indexes are gone; version enumeration also prevents a base-blob deletion
or replacement from hiding protected versions. Conflicting versions, chain gaps,
missing evidence, or verification errors yield `INVALID`, `PARTIAL` evidence,
and an unsuccessful CLI exit status. A manifest inventory that cannot be listed
yields `INVALID` with the cause in `sealFailures` but keeps the Table evidence
statuses. Participant filtering happens after this whole-scope check, so a
failure anywhere in the assessment still invalidates a participant export's seal.
Participant exports embed manifests with only the exported events' entries and a
`redactedEventCount`; the complete version remains verifiable in storage by blob
name and version. Exported manifests contain inventory hashes, not image data.
New unsealed arrivals are reported explicitly; sealing is an inventory checkpoint,
not a declaration that an assessment can never produce another event.

There are no current `AuditControl` producers. This iteration seals canonical
events and their required storage relationships, not arbitrary Azure transport
metadata or future control/hold records. It introduces no mutable latest pointer,
second manifest index, database migration, or outbox cleanup. Retention is extended
conservatively to `retentionBatchFor(now)` while a retained scope is visited,
including terminal scopes; final retention/deletion orchestration is separate.
An already expired policy fails closed instead of pretending uninterrupted WORM.

Deployment is opt-in: set `assessmentAudit.sealer.enabled: true` and a distinct
`assessmentAudit.sealer.serviceAccountName`. The sealer inherits the audit worker
image, resource and scheduling settings. Provision that identity separately with
Table read and manifest-container read/create/version immutability-policy rights;
it does not need Table mutation or image-container access. Keep the dispatcher
identity unchanged. The manifest container must support version-level immutability
and blob versioning. No cloud permissions or environment enablement are applied by
this code change. Before enabling on staging, prove create/read/lock/readback and
replay with the actual managed identity, then submit a synthetic assessment, wait
for a successful sealer run, and verify both `sealedAt` in PostgreSQL and `SEALED`
in a fresh CLI export. Hatchet failures and the existing delivered-unsealed backlog
monitor are the operational failure signals; no sealer-specific heartbeat is added.

## Azure delivery and verification

The dispatcher claims at most 100 rows and 8 MiB per PostgreSQL lease batch
and processes up to eight deliveries concurrently. A Hatchet run keeps claiming
batches for 40 seconds and then finishes the batch in flight, which normally
ends it inside the task's default 60-second execution timeout and before the
next one-minute tick. Rows per run therefore depend on Table latency; a backlog
that outlasts one run continues on the next tick. A batch that delivers nothing
and only releases rows for retry ends the run early, so a failing Table is
retried once per tick instead of continuously. The dispatcher settles a leased row through its
primary key and lease owner only: the `deliveryState` check guarantees that a
row has a lease owner exactly while it is `LEASED`, and a `deliveryState`
filter would move these updates onto a state index whose scan grows with the
backlog. It recomputes and validates the complete canonical envelope against
the denormalized outbox columns before delivery. Schema/canonical corruption and
different-value append conflicts are quarantined with stable reason codes;
ordinary storage failures return to `PENDING` with full-jitter exponential
backoff from two seconds to five minutes. Successful rows remain
`DELIVERED_UNSEALED` until the separate sealer verifies an immutable manifest.
Neither worker deletes them.

Canonical bytes are stored as deterministic 48 KiB `Edm.Binary` chunks. The
event root, locator, and retention-index rows contain hashes and query metadata.
Participant UUID is an ordinary property, never a partition or row key. Normal
delivery uses only Table entity create and read: an Azure `409` counts as an
idempotent replay only after the existing entity is byte-for-byte equivalent.
Update, merge, upsert, and delete are absent from the adapter.

The table layout is:

```text
AuditEvidence
  PK v1|<quiz>|<epoch>|<UTC-day>|<event-shard>
  RK c|<event>|<chunk-index> or e|<event>
AuditLocator
  PK v1|<event-shard>, RK <event>
AuditRetentionIndex
  PK v1|<quiz>|<epoch>|<event-shard>, RK event|<event>
```

`klicker-audit verify --event-id <uuid>` resolves the locator, reconstructs the
chunks, and validates byte length, content hash, event hash, canonical JSON,
schema, and identity. `klicker-audit export --live-quiz-id <uuid> --output
<path>` verifies and exports all epochs, with optional epoch and stable
participant UUID filters. Evidence never goes to stdout. The CLI creates a
same-directory `0600` temporary file, flushes it, installs it atomically, and
refuses replacement unless `--force` is explicit. Exports report `UNSEALED`,
`PARTIALLY_SEALED`, `SEALED`, or `INVALID` from independent storage verification;
an empty query reports
`NO_ROLLOUT_RECORD`, not proof that an unknown pre-instrumentation assessment
did or did not exist, and carries the explicit
`PRE_INSTRUMENTATION_DELETION_UNKNOWABLE` limitation. A participant export
keeps shared assessment context, excludes events scoped to other participants,
and reports whether any target-participant evidence was found. Evidence without
a baseline reports `BASELINE_MISSING`; it never claims covered status.

New audit evidence stores only the image links already embedded in element
content. An unchanged URL does not establish that the served bytes stayed the
same, and historical image rendering is not guaranteed. Exports verify audit
envelopes and baseline hashes, never the image target.

Historical captured-media events, baseline parts, and retention-index rows remain
readable under their original version-1 schemas. Their recorded hash/address
consistency remains part of legacy envelope verification, without fetching any
image. The capture adapters and scheduled retention renewal are removed;
existing immutable blobs are not deleted or unlocked.

For local database-backed audit tests, initialize a verified disposable database
through the guarded migration reset, not schema push alone: the migration SQL
installs CHECK constraints that Prisma's schema push cannot express. Never reset
or mark an existing retained database to make the test guard pass.

## Operations

The dispatcher deployment runs the dispatcher and monitor once per minute
with the Table-data identity. The backend writes the PostgreSQL outbox without
audit Blob access. The ordinary general worker excludes privileged audit tasks;
the dispatcher accepts only its exact task set, and the retired `media-policy`
role is rejected. Storage configuration still accepts account-root Table and
Blob endpoints for evidence and manifest/export adapters; storage keys, SAS
URLs, and connection strings are not options.

The monitor logs a metadata-only snapshot and marks its Hatchet run failed for
critical backlog, stale dispatcher heartbeat, quarantine, different-hash
conflict, durable rollout activation failure, or a covered submission
that has not reached a terminal outbox outcome within the threshold. `/metrics`
exposes aggregate backlog, heartbeat, monitor status, quarantine, conflict,
unsealed-byte, activation-failure, and
non-terminal-submission gauges, all labeled by environment and worker role.
The dispatcher `ServiceMonitor` target and role-filtered alerts detect an
unavailable worker, stale heartbeats, and monitor critical status. Owner-only
alert routing remains an infrastructure exit gate.
The monitor also forecasts the remaining weeks before the configured
`DELIVERED_UNSEALED` byte budget is exhausted from the observed weekly growth
rate; it raises a warning below eight weeks and a critical alert below four
weeks. Production capacity and growth values are supplied through
`ASSESSMENT_AUDIT_DELIVERED_UNSEALED_CAPACITY_BYTES` and
`ASSESSMENT_AUDIT_DELIVERED_UNSEALED_GROWTH_BYTES_PER_WEEK` and must be
positive when monitoring is enabled.

The non-terminal submission query is a PostgreSQL anti-join scoped by quiz,
lifecycle epoch, and correlation ID, which is the submission ID. The same count includes submissions whose only
evidence is `SUBMISSION_PROCESSING_FAILED`, until any acceptance or terminal
outcome for the submission appears in that epoch. A migration-owned partial index covers
`SUBMISSION_SERVER_ACCEPTED` rows, and a companion composite index accelerates
terminal-event lookups; Prisma does not currently express the partial-index
predicate in the schema. Before launch, staging must capture
`EXPLAIN (ANALYZE, BUFFERS)` for this query at representative volume and keep
the result with the rollout evidence.

The staged rollout command is:

```bash
# inspect without mutations
pnpm --filter @klicker-uzh/graphql script:stg -- \
  src/scripts/activateAssessmentAudit.ts --dry-run

# activate the configured all selection and make the scan resumable
pnpm --filter @klicker-uzh/graphql script:stg -- \
  src/scripts/activateAssessmentAudit.ts --scan-id <stable-operator-uuid>
```

Explicit `--quiz-id <uuid>` flags override configuration for a bounded repair.
The operator must archive the scan output, verify that no entry remains pending
or failed, export and independently verify the evidence, and check both
worker metric sets before expanding rollout. Empty or pre-instrumentation
results retain the explicit limitations documented above.

## Verification

The audit package has pure contract/storage/operator tests, PostgreSQL
integration tests, and provider-conformance tests through the real Azure SDKs
against pinned Azurite. The storage tests cover multi-entity chunk
reconstruction, identical replay, partial-write recovery, different-content
conflict detection and immutable manifest storage. Production Azure RBAC and service
behavior remain staging exit gates because Azurite does not emulate managed
identity or every Azure service constraint. The PostgreSQL integration suite
refuses non-local database hosts and covers atomic commit and rollback,
deletion survival, idempotent retry and conflict, concurrent disjoint claims,
lease recovery, database checks, and the absence of audit-table foreign keys.
GraphQL's database-backed tests additionally cover activation commit/rollback,
exact retry versus changed snapshots, rollout resumption and gap accounting,
automatic all-mode activation, and atomic reopening.
Layer 4 adds registry metadata and producer-boundary coverage tests plus focused
tests for exact configuration/block/instance snapshots, deterministic
response/reset hashes, effective-permission filtering, public image-link
preservation, and retained legacy media export compatibility. The coverage
test verifies that every registered event name occurs in a listed production
source; legacy media events are retained for read compatibility and excluded
from active producer coverage. The test does
not claim to statically prove every runtime call site.
Layer 5 adds loopback Response API tests and real-PostgreSQL processor tests for
all supported response families, stable receipts, duplicate and changed-answer
commands, late and missing-participation rejection, persistence/evidence
rollback, retry/recovery, terminal cardinality, and dispatcher outage/drain.
It also covers acceptance of participants who left the leaderboard (course
participation, not `Participation.isActive`, grants assessment access),
delayed processing and retries across reopening, and stale Redis/database block
executions. The Response API forwards
the execution number from the signed correlation token, never from a caller
field. The processor binds acceptance to that execution and the receipt-time
audit epoch; subsequent retries keep the same command binding. A completed old
command is replayed without changing the new lifecycle; an unfinished old
command receives a terminal rejection in its original epoch. Redis aggregation
checks execution atomically with its writes. Quiz reset serializes with response
persistence and captures deleted-response evidence inside that transaction.

Deploy the Response API and assessment processor contract together. Drain
pre-upgrade Hatchet submissions before enabling coverage: a legacy queued
command without a signed execution binding is explicitly rejected, not assigned
the current execution. Owner exports require matching baseline IDs and epochs
for coverage, preserve duplicate-root conflicts, and report
`EVIDENCE_INCOMPLETE` instead of `COVERED` when any other event fails verification.
The Playwright core workflow also proves that a PWA retry reuses the same
submission UUID; the Response API tests prove the receipt contract itself.
These local proofs do not replace the staging Azure conformance, owner export,
full covered-assessment browser flow, or burst/RSS gates required before this
draft layer can leave draft status.

```bash
pnpm --filter @klicker-uzh/audit check
pnpm --filter @klicker-uzh/audit test
pnpm --filter @klicker-uzh/audit build
pnpm --filter @klicker-uzh/graphql exec vitest run \
  test/assessmentAuditBaseline.test.ts \
  test/assessmentAuditActivation.test.ts \
  test/assessmentAuditRollout.test.ts \
  test/assessmentAuditProducers.test.ts
pnpm --filter @klicker-uzh/audit exec vitest run \
  test/producer-coverage.test.ts \
  test/event-registry.test.ts \
  test/table-mapping.test.ts
pnpm --filter @klicker-uzh/response-api test
pnpm --filter @klicker-uzh/hatchet-worker-response-processor test
```

The test command needs a disposable local PostgreSQL database with all Prisma
migrations applied and the pinned Azurite service. Both are part of the
devcontainer and `.github/workflows/test-graphql.yml` CI job.
