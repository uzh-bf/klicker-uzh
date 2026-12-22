---
type: Domain Model
title: Domain Model
description: Core entities (User vs Participant, Course, Element, activities), status lifecycles, and the two-track gamification system.
timestamp: '2026-09-07'
tags:
  - backend
  - prisma
---

# Domain Model

**The fact most likely to be guessed wrong: gamification runs on two separate tracks.** Points require an _active_ `Participation` in the course and land in `LeaderboardEntry.score`; XP accrues **unconditionally** and lands on `Participant.xp`. Both are computed in `packages/graphql/src/services/stacks.ts:computeAwardedPointsAndXP` — points throttled per instance via `options.resetTimeDays`, XP throttled by the `XP_AWARD_TIMEFRAME_DAYS` constant. A participant who left the leaderboard still earns XP.

Schema sources live in [packages/prisma/src/prisma/schema/](../packages/prisma/src/prisma/schema/) (split by area — see [Data & Migrations](./data-and-migrations.md)).

## Two user populations

|           | `User` (`user.prisma`)    | `Participant` (`participant.prisma`)               |
| --------- | ------------------------- | -------------------------------------------------- |
| Who       | Lecturers/admins          | Students                                           |
| App       | frontend-manage / control | frontend-pwa / chat                                |
| Login     | Edu-ID OIDC, delegated    | username/password, SSO, magic link, LTI, temporary |
| Role enum | `USER` / `ADMIN`          | `PARTICIPANT` / `TEMPORARY_PARTICIPANT`            |

They are unrelated models — never conflate them. A `Participant` joins a `Course` through **`Participation`** (`@@unique([courseId, participantId])`, carries `isActive`) — the domain word is _Participation_, not "Enrollment". Course names like "Testkurs" are seed data only (`packages/prisma-data/src/data/seedTEST.ts`).

`Participation.isActive` is the **course-leaderboard opt-in**, not an enrollment flag. It defaults to `false`; joining the course leaderboard flips it to `true`, and leaving the leaderboard sets it back to `false` while keeping the row and collected points. The existence of the `Participation` row is the course-membership check used by participant chatbot discovery, participant chatbot access regardless of `isActive` (`apps/chat/src/lib/server/apiGuards.ts:requireParticipation`), and student MCP practice access. Assessment course access and assessment report issuance are backed by the **accepted course invitation** plus an active participant account — never by `Participation.isActive` — so leaderboard-inactive students keep their assessment and practice access.

### Participant data-use choices

Research and learning-analytics choices are participant-global current state on
`Participant`, not course-scoped history. `researchConsent` and
`learningAnalyticsConsent` both default to `false`; their choice timestamps and
disclosure-version fields describe the current decision. Every completion and
choice change is also appended to `ParticipantDataUseEvent`, an audit row per
participant and revision; an immutability trigger blocks updates, deletes, and
truncation, and analytics withdrawal requests reference the revision that
recorded them.

`researchConsent = true` allows a future research export to include all stored
canonical data for that participant; `false` excludes all of it. Returning to
`true` makes all stored canonical data eligible for future exports again.
`learningAnalyticsConsent = true` allows eligible individual learning analytics
to include all stored activity history after a course has been recomputed
strictly after the current choice; `false` excludes individual learning
analytics. The privacy policy also makes Learning Analytics voluntary at course
level, but no course-level activation setting exists in this schema yet;
`Course.areAnalyticsValid` records only whether previously computed data are
still valid and must not be reused as that setting. The course-level choice is
owned by a later layer.

An analytics withdrawal request is created only on a true-to-false transition.
The migration initializes existing accounts with
`learningAnalyticsConsent = false` and records no choice, so legacy analytics
data for an account whose first recorded choice is false is not represented by
any withdrawal request. Consuming the queue is therefore not, by itself, a
legacy-data cleanup strategy. Before the consent release, the legacy Python
analytics package and all four GraphQL analytics reads are contained. Running
old collectors must be stopped, and any retained derived data requiring deletion
must be reconciled before users receive the updated policy promises. Full
consent-aware processing remains a later layer; `true` alone does not activate
it. Operational answers, points and assessment records are not LA derivatives.

`Participation` remains the course-membership row and keeps its existing
leaderboard meaning. It carries no research or learning-analytics choice or
history, and participants have no per-course data-use choice in this schema.

The public Prisma schema is the sole authority for these models. Catalyst must
pin the exact immutable public commit and digest it consumes; a moving branch,
dirty tree, or generated Analytics mirror is not provenance. The stored fields
alone do not enable export, computation, or workflow dispatch.

Chatbot and live-quiz analytics rows reference their owning `Chatbot` or
`LiveQuiz` instead of storing a second, independently writable `courseId`.
Course-scoped analytics joins through that owner, which keeps course ownership
consistent by construction. Participant live-quiz point totals retain the
canonical fractional `REAL` values.

### Assessment participant invitations

`ParticipantInvitation` records the intention to admit one email address to one SSO course before a `Participation` necessarily exists (`packages/prisma/src/prisma/schema/participant.prisma:ParticipantInvitation`). Email and course are unique together; the optional `matriculationNumber` is administrative metadata. Its `InvitationStatus` lifecycle has two states: `PENDING` and `ACCEPTED`. An accepted row links a `Participant` and records `acceptedAt`; it is retained as the admission record.

Invitation creation normalizes emails and matriculation numbers, reports invalid rows without failing the rest of a batch, and immediately accepts an invitation only when exactly one active `Participant` is identified through verified **affiliation** `ParticipantAccount` records (`packages/graphql/src/services/participantInvitations.ts:createParticipantInvitations`). Assessment-course imports accept at most 200 rows per request; larger files must be split before submission. A duplicate email does not create a second row; a newly supplied matriculation number updates only a `PENDING` invitation, while accepted admission records remain immutable. Unexpected database failures surface through GraphQL instead of becoming row-level success data. Lecturer-side deletion is deliberately narrower than course deletion: only `PENDING` invitations can be removed (`packages/graphql/src/services/participantInvitations.ts:deletePendingAssessmentParticipantInvitation`).

## Content hierarchy

- **`Element`** (`element.prisma`) — a question-bank item owned by a `User`; versioned via `version`/`originalId`; `type: ElementType`; options live in a typed `Json` field.
- **`ElementInstance`** — a _placement_ of an Element inside an activity. `type: ElementInstanceType` = `LIVE_QUIZ | PRACTICE_QUIZ | MICROLEARNING | GROUP_ACTIVITY`. It **snapshots** `elementData`/`options` at publication time and accumulates `results` — editing the source Element does not change published instances.
- Grouping differs by activity: **`ElementStack`** (ordered instance group) for PracticeQuiz/MicroLearning/GroupActivity; **`ElementBlock`** (with scheduling status) for LiveQuiz only.

`ElementType`: `SC, MC, KPRIM, FREE_TEXT, NUMERICAL, CONTENT, FLASHCARD, SELECTION, CASE_STUDY, QR_SCAN`. Type-specific behavior is dispatched in `packages/graphql/src/services/stacks.ts` (correctness: `evaluateChoicesAnswerCorrectness`; per-type grading and response-format branches). Pure scoring math is in `packages/grading/src/index.ts`: `gradeQuestionSC`, `gradeQuestionMC` (hamming-distance partial credit), `gradeQuestionKPRIM` (0 wrong → full, 1 wrong → half, else 0), `gradeQuestionNumerical`.

`QR_SCAN` elements keep their 72-bit URL-safe opaque code in the nullable, unique `Element.qrScanCode` column. `packages/util/src/elements.ts:processElementData` intentionally omits that column when snapshotting participant-facing `ElementInstance.elementData`; participant GraphQL data therefore contains the prompt and content-free options, never the answer token. Creation and duplication generate independent codes, editing preserves the existing code, and the owner-only `qrScanPrintData` query returns it only after both an `OWNER` permission check and an exact-owner service predicate. Element discriminators are immutable during edits, preventing a QR mutation from overwriting another element type's options.

The print contract (`packages/graphql/src/services/elements.ts:getQrScanPrintData`) creates up to 20 distinct decoys in memory for each request; decoys are never persisted or included in participant APIs. The manage print view randomizes real/decoy card order with the browser CSPRNG, gives every printed card a neutral station label, and keeps the answer legend screen-only.

QR Scan questions can be placed only in Escape Room activities, including Live Quiz Escape Room blocks. Participants scan through the browser's native `BarcodeDetector`/camera APIs when available or enter the printed code manually; both paths require the canonical 12-character URL-safe format. Stack and Group Activity modes grade against the private source-element code in GraphQL services; Live Quiz performs the same comparison synchronously in the response API before publishing an accepted response event. Well-formed decoys are ordinary incorrect answers and trigger the normal lockout; malformed values fail before grading.

## Chatbot response examples

`Chatbot` has at most one `ResponseExampleSet`. Each set owns current,
mutable `ResponseExample` rows scoped by exact `chatMode`, plus
`ResponseExampleEvidenceReference` rows that retain source, chunk, content-hash,
and citation-anchor lineage without storing source bodies. A response example
has one of the statuses `CANDIDATE`, `APPROVED`, `NEEDS_REVIEW`, or `REJECTED`.

The set stores a deterministic SHA-256 digest of its canonical content and
lineage projection. Review edits update the current row and digest; there is no
revision-history model. Deleting the chatbot cascades through the set, examples,
and evidence references. Synthetic candidates and evidence-eligible fixtures
are created only by local and test setup, not by a production caller.

## Course chatbots

`Chatbot` belongs to one owning `User` and one `Course`. Its lifecycle is
`DRAFT`, `PENDING_APPROVAL`, `REJECTED`, `PUBLISHED`, or `PAUSED`; participants
can access only a published chatbot when a `Participation` exists for the
owning course. Publication approval is separate from account-level AI usage
authorization. Published setup edits are saved in `draftConfig` with a separate
`revisionStatus` and monotonic `revisionVersion`. Students use the live fields
until the exact pending revision is approved; approval preserves identity,
history, balances, and the original publication date. See
[ADR 0043](./adr/0043-review-chatbot-revisions-before-activation.md).

The nullable `Chatbot.standardModeConfig` JSON value stores the constrained
Tutor, Explainer, Quizzer and Writing Coach configuration: mode flags plus
course name, subject domain, language of instruction, and an optional scope
note. The owner-only `saveChatbotRevision` mutation accepts full replacements
through its `standardModeConfig` section in editable first-publication or
revision states and fences every save with the authoring
version so a concurrent submission cannot be overwritten. Published changes
remain staged until approval. Tutor and Explainer do not require
a knowledge base, and a mode without a retrieval binding of its own is not
hidden on account of another mode's required binding, and an approved custom
mode inherits a required Tutor or Explainer `doc_query` binding retagged to the
selected mode. Participants see only approved custom modes, while a saved draft
mode stays visible to the owner preview. Quizzer remains independently
configurable and can serve as the only mode without a KB. Publication requires at
least one enabled standard mode or eligible custom mode in the reviewed revision.
Missing or malformed persisted values
derive all three flags from legacy mode opt-outs/defaults, while valid legacy
two-flag values derive Quizzer from its legacy opt-out/default. The owner-only
Manage projection exposes the combined effective settings, never raw
`systemPrompts`. Participant GraphQL projections expose only the resolved mode
options, never this owner configuration or raw system prompts. The chat compiler
keeps the platform scaffolding authoritative. New chatbots have a fixed `gpt-6-luna`
model policy (`auto` where the registry lacks it) with no reasoning entries. The strict owner-only
`saveChatbotRevision` mutation enforces fixed versus participant-choice
cardinality and model-specific reasoning invariants through its `modelPolicy`
section. Granular save mutations are removed. Legacy fixed rows
resolve through the `CHAT_PRIMARY_MODEL_ID`-aware runtime semantics, and
retired-only lists use Luna without a migration. Manage exposes one optional
Chatbot framing field with a 200-character UI limit. The persisted parser
accepts up to 1000 characters so an existing longer framing note survives a
mode-only save, while Quizzer compilation receives only that scope note.

## Activities

Four activity models in `quiz.prisma`: `LiveQuiz` (formerly "session" — `originalId` and old code names survive), `PracticeQuiz`, `MicroLearning`, `GroupActivity` (plus `GroupActivityInstance`, parameters/clues). The Prisma **view** `UserActivities` unifies all four for listing.

Lifecycle enums:

| Enum                 | Values                                               | Applies to           |
| -------------------- | ---------------------------------------------------- | -------------------- |
| `PublicationStatus`  | DRAFT, SCHEDULED, PUBLISHED, ENDED, GRADED, TEMPLATE | all four activities  |
| `ElementStatus`      | DRAFT, REVIEW, READY                                 | Element              |
| `ReviewStatus`       | INCOMPLETE, REVIEWED, MODIFIED_AFTER_REVIEW          | activity review flow |
| `ElementBlockStatus` | SCHEDULED, ACTIVE, EXECUTED                          | LiveQuiz blocks      |
| `AccessMode`         | PUBLIC, RESTRICTED                                   | LiveQuiz             |

`ElementStatus` is manually controlled advisory metadata on an Element. `DRAFT`
means unfinished, `REVIEW` means review requested, and `READY` means considered
reusable. New Elements default to `READY`. The value does not gate activity use,
auto-transition, reset after an edit, or imply reviewer assignment or approval;
users with at least read access retain the deliberate permission to change it.
This is separate from activity `PublicationStatus` and the activity
`ReviewStatus` flow.

Scheduled publication/ending is executed by the Hatchet general worker — without it, SCHEDULED activities never go live (see [Async & Workers](./async-and-workers.md)).

## Knowledge bases

Lecturer-owned knowledge bases use `KB` with child `KBResource` records (`packages/prisma/src/prisma/schema/knowledge.prisma:KB`, `packages/prisma/src/prisma/schema/knowledge.prisma:KBResource`). A resource is either a private uploaded blob or a public HTTP(S) URL. URL registration rejects credentials, fragments, secret-like query parameters, non-standard ports, and literal local, private, reserved, or IPv6 destinations through `packages/util/src/publicUrl.ts:normalizePublicHttpUrl`. Dispatch preparation resolves and pins every redirect hop to a public IPv4 address; the ingestion platform still enforces its own independent egress policy.

The KB is the source of truth for two derived representations: a Milvus index for semantic RAG and a FalkorDB knowledge graph for GraphRAG, question generation, visualization, and other graph-based AI features. Both representations use the same KB resource set; there is no graph-specific resource selection. Chatbots consume these KB-owned representations through their enabled KB binding rather than owning either representation.

Ownership follows three explicit system boundaries. Klicker owns KB product state, authorization, graph lifecycle, graph quota enforcement, and the lecturer/student experience. Catalyst owns graph generation, FalkorDB operation, the GraphML archive, graph-quality evaluation, and KG-system end-to-end tests. AI infrastructure owns data-ingestion, doc-processing, and pgvector. Catalyst consumes those provider contracts but does not import their code or control their operational lifecycle. This boundary is recorded in [ADR 0011](./adr/0011-catalyst-owns-knowledge-graph-runtime.md).

Knowledge graphs are optional per KB. A lecturer-level public-beta feature flag grants permission to enable the capability, but it changes no KB by itself. A lecturer with that permission explicitly opts individual KBs into graph generation; student graph access requires both that opt-in and a successfully published graph. The backend admits new opt-ins and rebuilds through the per-actor `ai-beta` rollout, while leaving existing read and cleanup paths available; the general worker keeps its own `KB_GRAPH_DISABLED` deployment switch for dispatch.

The two representations have independent lifecycles. Milvus ingestion remains resource-scoped and determines ordinary RAG readiness. FalkorDB generation is an expensive, KB-wide operation performed by an external graph-generation system outside this repository, and it consumes the processed documents ingestion already produced rather than the original blobs and URLs. Each build spends the KB owner's semester graph quota. A build starts either from an explicit request by a user with KB-edit permission or from scheduled graph preparation, which acts for the KB owner through a trusted system trigger without a session and applies the owner's own AI entitlement, which includes the `ai-beta` rollout. `KBGraphBuild.origin` records which of the two started a build (`USER` or `SYSTEM`). Scheduled preparation only covers KBs with the per-KB opt-in, an explicit supported subject and language, and serving course content; it always uses the Standard tier, never publishes a chatbot or enables GraphRAG or the concept map, and never rebuilds a graph whose published build already matches the desired preparation. The worker rechecks the global switch, KB opt-in, and reservation before the external effect; an already accepted external run is still reconciled if a gate changes afterward. A graph build failure does not block or regress the Milvus representation.

The KB's content revision is a digest over the active serving set — the `resourceId` and `activeContentSha256` of every non-deleted resource with an active hash — computed on demand rather than materialized on `KB`, so concurrent ingestion never serializes behind a single row. A resource stays in that set while a newer lecturer operation is `QUEUED` or `PROCESSING`; the pending operation state never suppresses its still-serving revision. A build request pins a KlickerUZH-generated build id, the KB id, that digest, and the per-resource hashes; the external system resolves them to processed documents and must fail the build when what it reads does not match. `KBGraphBuild` is the append-only build ledger, mirroring `KBIngestionRun`: its UUID is the build/idempotency key handed to the external system, which answers with its own operation id. `KB.activeGraphBuildId` is the single build slot and `KB.publishedGraphBuildId` names the build FalkorDB currently serves. At most one build is active per KB, claimed by conditional update, and a repeat request for the revision already building returns that build. When the KB advances mid-build the running build still finishes and publishes for its own revision; nothing is cancelled, the running build queues no follow-up build itself, and KB edits are never blocked. Scheduled preparation picks up the newer revision once its quiet period has passed. Reconciliation uses the versioned terminal-result handoff with cron polling as backstop; provider status alone is never a publication proof: a W1-versioned terminal result must match the build, KB, owner, run, source digest, graph name, artifact, and metering identity before settlement.

Nothing lands in FalkorDB until a build is complete: each build writes to its own recorded graph name and the published pointer moves only to a successful build, so no reader ever observes a partial graph and a failed build leaves the serving graph untouched. An operational FalkorDB graph that is no longer active or published stays through a bounded retirement grace period before KB maintenance sweeps it. A successful build's GraphML export follows the longer knowledge-base archive lifecycle: it remains while the knowledge base exists and for 30 days after deletion, and it is excluded from the resource quota. Failed or incomplete builds do not create a durable GraphML archive.

FalkorDB is a reconstructible serving projection rather than the durable graph record. Completed GraphML artifacts form the graph archive and recovery source; a restore validates build identity, source digest, provenance, and graph counts before publication moves. The operational trade-off is recorded in [ADR 0010](./adr/0010-graphml-archive-recovers-falkordb.md).

The restore half of that decision is not built yet: no code in this repository imports a GraphML export back into FalkorDB (roadmap W4 step 6). Until it lands, losing FalkorDB means rebuilding every affected graph from its sources at the lecturer's cost, even though the archive itself is now retained for the full knowledge-base lifetime per [ADR 0015](./adr/0015-graphml-follows-kb-lifecycle.md). Operationally: the archive protects the record, not the recovery time.

Every successful GraphML version remains archived while its KB exists. Deleting the KB starts a 30-day recovery grace period, after which maintenance purges its archived graphs. Long-term archival beyond that beta policy requires a new general-availability decision. The lifecycle is recorded in [ADR 0015](./adr/0015-graphml-follows-kb-lifecycle.md).

Version identity is the build ledger, not a separate version table. `KBGraphBuild` rows are append-only, each row is one attempt and the immutable record of the graph it produced, and the knowledge base's `activeGraphBuildId`/`publishedGraphBuildId` pointers are the only liveness state. Unified SC, MC, KPRIM, and flashcard generation keys `ElementGenerationBuild` off that build id instead of minting a second graph-version identity. Its generated drafts and reviews are build children, while each initial generation or flashcard retry provider call has an append-only `ElementGenerationSpend` keyed by the durable dispatch attempt. Keeping one reviewed draft atomically stores its visible canonical element payload, creates one ordinary `Element`, and links `savedElementId` while moving the draft to `ACCEPTED`; the revision fence rejects stale submissions and an exact retry returns the existing link without creating a duplicate. `REJECTED` drafts remain in the build ledger, and legacy accepted-but-unsaved drafts can still use the bounded batch recovery path. This is recorded in [ADR 0017](./adr/0017-graph-build-ledger-is-canonical.md).

Graph quota, AI credentials, and billing are separate concerns. Klicker enforces a non-sensitive per-lecturer, per-semester monetary quota and a per-build maximum in integer minor units, with persisted usage counters bounded to the database integer range. `KBGraphQuota` is locked while a reservation is created or settled; graph builds record `RESERVED`, `SETTLED`, `RELEASED`, or `NEEDS_HUMAN_REVIEW` so duplicate terminal delivery cannot double-charge. Before graph dispatch it reserves the estimated maximum cost and durably claims the provider-dispatch phase; an accepted run whose id cannot be correlated retains its reservation for human review and is not externally retried. Catalyst later reports actual metered cost against the build id and Klicker settles the reservation idempotently. A valid non-success result with metering settles actual usage without publishing, while an unmetered non-success releases only an ordinary reservation. A malformed, mismatched, over-reserved, overflowed, or unmetered success result holds the reservation for human review and never publishes. After a timeout, a matching late success can reclaim and publish only when no newer build exists and the current active-resource digest still matches; stale or superseded late results settle usage without publication. Cleanup claims also fence successful late results, so an artifact that is already being deleted cannot be resurrected as published. Automatic release only closes an ordinary `RESERVED` build; a later valid callback may reconcile a held build once before cleanup, while another malformed or failed result remains held.

Element generation spends from that same lecturer-semester quota. Each initial question/flashcard dispatch and each flashcard retry reserves one configured fixed price in a separate `ElementGenerationSpend`; the provider dispatch UUID is the idempotency key. Klicker validates deterministic coordinates first, claims the spend immediately before the provider call, and settles it only after acceptance or exact-run recovery. A definite failure before the claim releases it. An uncertain claimed outcome retains the reservation and fences redispatch while the provider index becomes consistent; after a 15-minute grace, only a definitive empty exact-attempt lookup releases the hold. Review and incomplete-publication events add no spend. The lecturer config keeps persisted quota currency separate from historical graph-build cost and reports quota-currency drift as unavailable. A configured semester limit at or above the granted limit takes effect at the next admission; a lower configured limit never shrinks a granted quota, which only a deliberate administrative row change can lower. This accounting contract is recorded in [ADR 0013](./adr/0013-klicker-reserves-and-settles-graph-cost.md). For UZH-issued credentials, sensitive lecturer-to-cost-account information stays outside the Klicker database and is maintained manually in a spreadsheet for the beta. BYOK lecturers are billed by their own provider, while Klicker quota controls still apply. AI-provider credentials are a reusable platform concern shared by every AI feature, not part of the knowledge-graph model. Consumer applications retain only opaque handles and safe status; the generic custody and runtime-resolution design remains a separate work item.

The lecturer sees the cost boundary before spending: estimated maximum cost, remaining semester quota, and worst-case resulting balance. The client disables a build whose selected estimate exceeds the displayed remaining quota, while the reservation remains authoritative and returns the current remaining amount if a concurrent spend causes a rejection. Both cases show the estimate and remaining quota as one actionable explanation. After Catalyst settles the build, the lecturer sees actual usage and cost. BYOK is identified as provider-billed; UZH-issued usage is identified as semester-billed.

The initial release is explicitly a beta and may open after the existing system tests and internal production canary pass. Curated real-model evaluation is a beta learning loop rather than an entry gate: Catalyst versions 30–50 reviewed, non-personal goldens from approved or synthetic sources and starts with local reports. That evidence gates widening, general availability, and graph-quality claims, as recorded in [ADR 0014](./adr/0014-beta-learns-before-quality-thresholds.md).

The last successfully published graph may remain available after the KB's active content revision advances, including after a resource is deleted or withdrawn. Staleness is the mismatch between the graph's pinned source digest and the current KB digest; timestamps alone are not the consistency contract. Klicker does not disable the graph automatically, and it does not surface staleness to students: the label appears only on the lecturer-facing KB and graph views, where the people who can spend a rebuild are the ones who see it. A provider `COMPLETED`, `FAILED`, `CANCELLED`, or timeout observation without the versioned result handoff clears the active slot, does not move the published pointer, and holds the reserved cost for human review; a later valid result may settle the ledger but still cannot publish without passing the same identity checks.

Resources move through `ADDED → QUEUED → PROCESSING → READY | FAILED`. `KBResource` stores the latest operation identity (`resourceVersion`, exact-byte `contentSha256`, attempt, and external operation), the independently active serving identity (`activeResourceVersion` and `activeContentSha256`), and the latest safe error code. `KBIngestionRun` is the append-only, resource-scoped ledger: lecturer dispatch uses the local attempt UUID, while a signed platform `resource.content_refreshed` event uses its event UUID and records the platform operation ID. A refresh advances only the serving identity, so it cannot overwrite a concurrent lecturer operation; the resource list and its status filter resolve through the stored lecturer attempt rather than the newest ledger row. A failed replacement therefore remains visible without erasing the previously active serving version. Ingestion transport and atomic status reconciliation are described in [Async & Workers](./async-and-workers.md).

Uploaded file resources can be replaced in place from the resource workspace. `requestKbFileReplacement` binds each upload ticket to one BLOB resource and its expected version. `confirmKbFileReplacement` accepts only a still-current ticket, atomically swaps the canonical source metadata, increments the resource version, creates the ingestion run, and queues it while preserving the resource id, title, material category, and active serving identity. The previously active AI content remains available until the replacement succeeds, but the old source file is deleted best-effort after confirmation and cannot be restored. A queue failure leaves the new canonical source in `FAILED`, so the ordinary resource retry path can ingest it without another upload.

Each resource also has one lecturer-controlled `KBResourceMaterialType`: `UNCLASSIFIED`, `COURSE_CONTENT`, or `ADMINISTRATIVE`. It is independent of the source type (`BLOB` or `URL`) and is metadata for organization only; it is not sent to data-ingestion and does not change retrieval, graph generation, or question generation. Existing resources default to `UNCLASSIFIED`, and the resource workspace can filter or update the value without creating an ingestion attempt.

The resource workspace's `ingestAllKbResources` mutation reconciles the complete owned KB, not the currently loaded table page or its filters. It claims only resources whose latest lecturer revision is not the active serving revision, skips current or already active resources, and skips in-flight attempts. Claims are made under the KB lock with conditional resource updates, then dispatched through the existing ingestion workflow in bounded batches after the transaction commits. A queue failure is recorded only for the still-current attempt, so repeated clicks and concurrent per-resource actions converge without creating duplicate external operations.

Deletion is asynchronous and fenced by `deletedAt`/`deletedById` on both `KB` and `KBResource`. Owner queries hide tombstones immediately, while a `DELETE` ingestion run advances the resource version and retains local correlation state until the external serving version and digest are both empty. `KBUploadTicket` persists every blob-scoped upload grant with the same 15-minute expiry; confirmation atomically consumes it after creating the resource. The restrictive KB relation keeps pending tickets discoverable while abandoned blobs wait through the 24-hour retention grace.

`KBChatbot` is the typed ownership link between a knowledge base and a chatbot. A chatbot may retain historical disabled links, but the partial unique index `KBChatbot_one_enabled_per_chatbot_key` permits at most one enabled knowledge base per chatbot. The corresponding KB MCP configurations are derived runtime state, not the ownership relation itself.

Each KB retains at most 1000 resource allocations. Its storage allowance defaults to 500 MiB; an administrator-controlled `storageLimitMiB` override applies consistently to admission, ingestion and metrics. Quota accounting includes hidden resource tombstones and unconsumed upload tickets, so asynchronous cleanup and concurrent upload requests cannot free or oversubscribe capacity early. A ticket reserves its declared bytes; confirmation converts that reservation into a resource without double counting. URL bytes become known during source preparation and atomically replace that resource's previous measured size under the parent-KB lock.

Lecturer-facing metrics are derived from these rows rather than stored counters. They distinguish visible resources and known bytes from retained quota usage, conservative 25 MiB reservations for legacy unknown-size rows, upload reservations, pending cleanup, and enabled chatbot consumers. The catalog computes the same measures with bounded grouped queries for one page of owned KBs.

## Escape Room modes

Practice Quizzes, Microlearnings, Group Activities, and individual Live Quiz blocks can be configured as Escape Rooms. `EscapeRoomConfig` stores the time limit, hint penalty, incorrect-answer lockout, optional introduction, and the scoring rules described below. `EscapeRoomAttempt` stores server-owned participant or group progress, start and completion times, accumulated penalties, used hint keys, per-stage outcomes, lockout expiry, and the `IN_PROGRESS | COMPLETED | EXPIRED` status.

### Scoring rules

`packages/grading/src/escapeRoomRules.ts` owns the rules for every Escape Room mode, so the same answer sequence costs the same time in each. A Live Quiz block reads them from its own `EscapeRoomConfig`.

- **Hints** are ordered per question. Revealing hint _i_ costs the hint's own penalty, else `hintPenalties[i]`, else `hintPenalty`. Used hints are recorded as `"<instanceId>"` for the first hint and `"<instanceId>:<i>"` after it.
- **Wrong answers** add `wrongAnswerPenalty` and count one attempt on the stage. When the count reaches `maxWrongAttempts`, the stage is revealed: `revealPenalty` is added, the stage counts as cleared, and no lockout applies. Below that limit the configured lockout applies.
- **Skipping** clears the current stage for `skipPenalty`; `null` disables it. Concurrent skips by team members are charged once.
- **Bonus**: with `bonusSeconds` set, the last stage is a bonus stage. The attempt completes when every other stage is cleared; the bonus stage then accepts one answer while time remains, and a correct answer credits `bonusSeconds`.
- **Penalties count only toward the ranked time.** The countdown ignores them, so an attempt expires at `startedAt + timeLimit` plus the grace period.
- **Ranking** orders attempts by solved stages (reveal, skip, and bonus excluded), then by ranked time: the last non-bonus stage outcome minus the start, plus penalties, minus the bonus credit. The lecturer dashboard shows the rank, the outcome counts, and the ranked time.

Individual attempts store outcomes in `EscapeRoomAttempt.stageOutcomes`, keyed by stack ID (by element instance ID in Live Quiz blocks). Group attempts append revealed, skipped, and bonus stages to `stageResponses` (with a `null` response for reveal and skip); their `stageOutcomes` hold the wrong-attempt counts and mirror the reveal, skip, and bonus outcomes that the participant view reads.

### Per-attempt numbers and typical mistakes

A numerical element can carry `parametrization` (variables, derived values, a solution formula with tolerance, and a number format) and `mistakes` (label, feedback, formula, tolerance) in its element options. `packages/graphql/src/lib/numericalParametrization.ts` owns the evaluator. Formulas are parsed with `mathjs` and checked against an arithmetic allowlist before they run, and a save is rejected with `INVALID_NUMERICAL_PARAMETRIZATION` unless 20 sample draws render. `mathjs` stays in `packages/graphql`; `packages/grading` only matches a response against precomputed `mistakeRanges`.

- **Seeds.** Each variable draws from a hash of `<attemptId>:<elementId>:<name>`, so an attempt keeps its numbers across reloads and reordered variables, and players and groups differ. Instance creation draws one fixed set (`instance:<uuid>`) and stores rendered content, `solutionRanges` and `mistakeRanges`; it keeps `contentTemplate` and `explanationTemplate` so escape stages can render again per attempt. Only escape stages render per attempt; every other activity uses the fixed draw.
- **Visibility.** `parametrization` and `mistakes` are exposed only on the lecturer `NumericalElement` type, never on the options type shared with participant element data. Explanations of open escape stages are withheld.
- **Statistics.** Answers to a per-attempt stage skip the shared instance results and statistics, because each player answers different numbers. Response records, points and XP are still written.
- **Mistakes.** A wrong or revealing answer within a mistake range records `<instanceId>:<key>` in the stage outcome's `mistakes` and returns the label and feedback (stack feedback, the `mistake` extension of `ESCAPE_ROOM_LOCKOUT` and `ESCAPE_ROOM_REVEALED`, or the Response API JSON). Live Quiz activation caches the ranges and labels next to the solutions. A mistake overlapping the solution is dropped, and bonus stages record none. The progress service counts mistakes per stage with labels from the instance data.

### Individual Practice Quiz and Microlearning

Participants must explicitly start one unique attempt per activity. The backend masks future stacks, validates that submissions target the current stage, claims concurrent submissions through Redis, grades exact response sets, applies the scoring rules, and completes the attempt once every non-bonus stack is solved, revealed, or skipped. Participant payloads never contain QR answer codes or unused hint text.

Hints are authorized against the current unlocked stack. Each request reveals the next hint in order and charges its penalty atomically; a request with no hint left is idempotent. Only the owning participant receives the restored `revealedHint` and `revealedHints` after reload. Lecturer hint editing uses patch semantics: omission preserves, blank or null clears, and non-empty values are trimmed.

Countdowns start from server-calculated `remainingSeconds` and `expiresInSeconds` snapshots and animate with the browser monotonic clock. Refetches after start, answers, hints, and lockout errors resynchronize those snapshots, while the server remains authoritative for expiry.

The lecturer progress dashboard is roster-based: every enrolled participant appears, including a `NOT_STARTED` row when no attempt exists. Reset requires WRITE access and is rejected while a response lifecycle claim is active. The prune job only marks finished attempts with `retentionProcessedAt`; finalized attempts (`COMPLETED`, `EXPIRED`) are kept, and only a lecturer reset deletes one. Response and instance statistics remain owned by the normal submission path.

### Group Activity

A Group Activity Escape Room has one shared attempt per `(groupId, groupActivityId)`, not one attempt per participant. Start and hint requests carry the group ID from the routed participant page; the server verifies that the activity belongs to the same course and that the authenticated participant belongs to that exact group before using it as the lifecycle actor. This remains deterministic when one participant belongs to multiple groups in a course, while concurrent starts by members of the same routed group converge on one attempt (`packages/graphql/src/services/escapeRooms.ts:startEscapeRoomAttempt`).

Each answerable instance of the stack, in element order, is one stage. The team clears stages in turn: `packages/graphql/src/services/groupEscapeRoomSubmissions.ts:submitEscapeRoomGroupActivityDecisions` accepts exactly one response for the current stage, rejects any other stage with `ESCAPE_ROOM_GATED`, validates the response shape and sample solution, and grades it in one serializable transaction. A correct answer appends the sanitized response to `EscapeRoomAttempt.stageResponses`. A wrong answer counts toward the reveal limit; below it, the shared lockout applies and the stage stays open (`ESCAPE_ROOM_LOCKOUT` with `attemptsLeft`), and at the limit the stage is revealed (`ESCAPE_ROOM_REVEALED`). Clearing the last non-bonus stage completes the attempt and writes the solved stages' responses as the instance decisions; revealed, skipped, and bonus stages contribute no decision. Concurrent answers by two members to the same stage clear it once. Content and flashcards may be displayed but are never stages. QR values are graded against the private source code and cleared before they are stored.

Participant details mask stages after the current one; cleared stages are returned with the team's answer through `EscapeRoomAttempt.stageDecisions`, and the participant page polls while the attempt is in progress so teammates see newly unlocked stages. Progress counts stages rather than stacks.

Hints and penalties are shared across every member and restored after reload. A hint can be revealed only for the current stage. Lecturer progress is group-roster based, including `NOT_STARTED` groups; resetting deletes both the shared attempt and its `GroupActivityInstance` so the group can restart cleanly.

#### Group Activity session clock

`EscapeRoomConfig.sessionClock` (off by default, locked after publication) gives a Group Activity escape room a lecturer-driven session. Other modes and groups without the clock never read the session fields.

- **Phases and transitions.** `sessionPhase` is `LOBBY`, `RUNNING`, `PAUSED` or `ENDED`. `setEscapeRoomSessionPhase` (WRITE access) applies LOBBY→RUNNING, RUNNING→PAUSED, PAUSED→RUNNING and RUNNING|PAUSED→ENDED as a Serializable compare-and-set on the current phase, so repeated or concurrent transitions apply once. RUNNING needs a `PUBLISHED` activity inside its window.
- **Phase check on every write path.** `assertEscapeRoomSessionRunning` runs inside the transaction of start, answer, bonus answer, hint and skip (the hint `UPDATE` carries the check as a condition). It never replaces the status and window checks. Lecturer reset is blocked only after the end.
- **Pause intervals and active time.** Closed pauses are stored in `sessionPauses`, an open one in `sessionPausedAt`. `getEscapeRoomActiveSeconds(from, to, session)` in `packages/types` subtracts the overlap with every pause and ends an open pause at `now`. The deadline (`isEscapeRoomExpired`), remaining time, ranked time, dashboard time spent, bonus window and the projector's `endsAt` use it. Only Group Activity call sites pass the session. Resume shifts the `lockoutUntil` of attempts whose lockout was running at the pause start; the payload returns `lockoutRemainingSeconds` so the PWA does not derive server time.
- **Effective phase.** `getEscapeRoomEffectivePhase` reports `ENDED` when the session ended, the activity is no longer `PUBLISHED`, or the window passed. Reads finalize `IN_PROGRESS` attempts of an effectively ended session as `EXPIRED`, which covers a start or answer racing the end.
- **Masking.** While the phase is `LOBBY` or `PAUSED`, all stages are masked for players. After the end they are shown.
- **End hooks.** `endGroupActivity` and `handleEndExpiredGroupActivity` call `endEscapeRoomSession` in their transaction. Ending expires running attempts and closes bonus windows.
- **Polling.** The PWA polls `escapeRoomSessionPhase` (group-checked, cheap) and refetches the full activity only when the phase changes.
- **Projector for group activities.** `escapeRoomProjector` accepts `groupActivityId`. Digest: `HMAC-SHA256(APP_SECRET, 'escape-projector:groupActivity:<id>')`, or READ access without a digest. With the clock on, the phase is the effective session phase, and `PAUSED` is returned as running with `paused`. Without it, `SCHEDULED` is lobby, `PUBLISHED` running, and `ENDED`/`GRADED` closed. Rows use course group names, no ids, and the debrief is withheld until closed. Page: `/courses/grading/groupActivity/<id>/escape-projector`.
- **Load smoke.** `util/load-test/escape-room-group.js` polls the phase query for about 400 students plus the dashboard and the projector.

#### Anonymous activity teams

`GroupActivity.escapeTeamSource` selects who plays a Group Activity escape room: `COURSE_GROUPS` (default) or `ACTIVITY_TEAMS`. It cannot change after publication. Activity teams belong to one activity, never to the course, and earn no course points, leaderboard entries or `QuestionResponse` rows. `packages/graphql/src/services/activityTeams.ts` owns them; login is described in the [auth model](auth-model.md#anonymous-escape-room-teams).

- **Owner of an attempt.** An `EscapeRoomAttempt` has exactly one of `participantId`, `groupId` and `activityTeamId` (database check constraint).
- **Visibility.** Course-group queries, starts and subscriptions exclude `ACTIVITY_TEAMS` activities. Members play on `/escape/<activityId>` in the PWA. All members see all clues, because seats come and go. Team answers stay on the attempt: they are not added to the shared instance results and write no group decisions.
- **Joining.** At most 6 members per team and 200 teams per activity, enforced under row locks. Team names are unique per activity. The optional PIN is encrypted at rest (`APP_SECRET`) so that the projector and the wizard can show it; participants only learn whether one is required. Failed PIN and code entries are limited per hashed address and per activity in Redis for 10 minutes.
- **Lecturer.** The shared dashboard lists every team, also before it starts. Removing a team deletes its members and attempt.
- **Retention.** `pruneEscapeRooms` deletes teams, members and attempts 30 days after the activity ended. In the same transaction it adds the per-stage counts to `EscapeRoomConfig.retainedStageCounts`, which the debrief table adds to live attempts.

### Live Quiz

A Live Quiz Escape Room is scoped to one non-assessment `ElementBlock` and one attempt per regular participant. It supports SC, MC, KPRIM, numerical, free-text, and QR Scan questions; temporary participants and assessment Live Quizzes are rejected. Participants explicitly start after the lecturer activates the block, and participant payloads reveal only the current uncleared question.

The response API validates the participant token, active quiz/block binding, attempt, lockout, expiry, and current stage before grading. Correct stages are recorded in an attempt-scoped Redis set, deterministic event IDs make accepted retries stable, and the response processor deduplicates delivery before updating ordinary Live Quiz statistics. A block-wide close gate drains active grading and accepted worker events before result aggregation, so a response cannot complete after the closure snapshot. Start, answer, hint, and lecturer reset share the same participant/block lifecycle claim, preventing stale answer or reset races.

The lecturer cockpit polls block-scoped progress, expands the owning course roster with `NOT_STARTED` participants, ranks attempts from `stageOutcomes` like the other modes (attempts completed before outcomes existed rank as solved at `completedAt` with their recorded penalties), and offers WRITE-authorized resets. Live Quiz templates preserve block settings and only the first per-instance hint, and no scoring rules; QR elements created from a template receive fresh private codes.

Closing a block finalizes its running attempts as `EXPIRED`. `deactivateLiveQuizBlock` does this only after `updateLiveQuizBlockResultsFromCache` returned a result, so a failed close leaves attempts running. The progress service applies the same expiry lazily to `IN_PROGRESS` attempts of an `EXECUTED` block, which covers a start that races the close. A stage is cleared when `stageOutcomes` records `SOLVED`, `REVEALED` or `SKIPPED`, or, for an unfinished attempt, when the Redis set has it, so finished attempts keep their counts after Redis expires.

`getEscapeRoomStageResults` normalizes every mode to per-stage outcomes, wrong attempts and hints for the lecturer table. A stage's debrief is stored in the element instance options as `escapeRoomDebrief`. It is kept out of the participant `ElementInstanceOptions` type, and the projector query returns it only once the block is `EXECUTED`.

The projector (`escapeRoomProjector`, page `/quizzes/<id>/escape-projector/<blockId>`) is readable without login with a digest `HMAC-SHA256(APP_SECRET, 'escape-projector:liveQuizBlock:<quizId>:<blockId>')`, or by a lecturer with READ access. The digest unlocks only that query for that block, not the results page, PIN or leaderboard profiles. The payload carries no attempt, participant or group ids. Participants are listed following the Live Quiz leaderboard opt-in (`Participation.isActive` in gamified courses, everyone otherwise), while the lecturer table lists everyone and ranks only opted-in participants.

## Course deletion

**Deleting a non-assessment course does not normally delete its live quizzes.**
The required `PracticeQuiz`, `MicroLearning`, and `GroupActivity` relations are
hard-deleted through the course cascade, while `LiveQuiz.courseId` uses
`SetNull`, so linked live quizzes are disconnected and remain in the activity
list. The optional `deleteDraftActivities` argument on
`packages/graphql/src/services/courses.ts:deleteCourse` additionally
hard-deletes linked live quizzes in `PublicationStatus.DRAFT`; live quizzes in
every other status are still disconnected. The lecturer UI keeps this option
off by default and describes it in activity-level terms: the asynchronous
activities already cascade with the course, while opting in additionally
removes linked draft live quizzes
(`apps/frontend-manage/src/components/courses/modals/CourseDeletionModal.tsx:CourseDeletionModal`).

`requestCourseDeletion` accepts the deletion request by setting
`Course.deletionRequestedAt` and handing the requester id and draft-live-quiz
option to the `process-course-deletion` Hatchet event. The marker immediately
excludes the course and all of its activities from user-facing reads; it is not
a user-visible progress state. Retained live quizzes reappear as unassigned
activities once the worker has completed the permanent deletion. Published live
quizzes block acceptance, and the worker clears the marker instead of deleting
if a live quiz was published, the course switched to assessment mode, or the
requester lost ADMIN/OWNER permission in the meantime.

## Course duplication

**Copies share Elements with the source — only the instances are new.** The manage frontend starts duplication through `startCourseDuplication`, which stores a Redis-backed job status, emits the `process-course-duplication` Hatchet event, and returns the job id immediately. The frontend persists that id in `localStorage`, polls `courseDuplicationStatuses`, and shows a success notification with an explicit action to open the copied course when the job reaches `COMPLETED`; it never navigates automatically. Failed, missing, or stale jobs are removed from the active notification UI. The worker still calls `packages/graphql/src/services/courseDuplication.ts:duplicateCourse`, which runs the actual copy in **one interactive transaction** (10 min timeout): afterwards either the full copy exists or nothing does. The legacy `createCourse(sourceCourseId: …)` path still routes directly to `duplicateCourse` for compatibility. Pre-checks that would otherwise produce a partial copy throw a `GraphQLError` with `extensions.code = COURSE_DUPLICATION_PARTIAL_FAILURE`, which the manage frontend maps to a dedicated toast (`apps/frontend-manage/src/components/courses/modals/CourseDuplicationModal.tsx:getCourseDuplicationErrorMessage`).

- **Permission contract (fail-closed):** course-level ADMIN (checked, then re-checked after `recomputeDerivedPermissions`), ADMIN on every selected activity, and ADMIN/OWNER **derived** permission on the Element behind every selected instance (`courseDuplication.ts:assertCourseDuplicationActivityAccess`, `courseDuplication.ts:assertCourseDuplicationInstanceAccess`). Any missing permission aborts the whole duplication.
- **Copied:** selected activities, including live-quiz random selection and ElementStack titles and descriptions (through the existing `manipulate*` services with a transaction client — creation invariants are not re-implemented), direct permissions of the course and of each copied activity (minus the duplicator's own row), `competencyTreeId`, `authType`, gamification/assessment flags. Every copied permission writes an `AuditLogEntry`. Ownership lives in each object's owner column rather than a permission row, so the duplicator becomes OWNER of the copy and any other source owner (course and each activity) is granted direct ADMIN on the copy when they differ from the duplicator (`courseDuplication.ts:grantDuplicatedAccessToSourceOwner`).
- **Not copied:** participants/participations, groups, results, leaderboards, responses. Copies land in DRAFT with zeroed `results`/`anonymousResults` and fresh `instanceStatistics` (`packages/util/src/elements.ts:getActivityInstanceConnectOrCreate`, duplication branch). Live-quiz PINs are regenerated, never reused; a SSO course's `pinCode` is nulled.
- **Shared elements:** duplicated instances connect to the **same `Element` rows** and keep the source instance's `elementData` snapshot (same item version the previous cohort saw, even if the Element moved on — `areInstancesOutdated` flags the drift). Element edits reach both courses only through the instance-update flow.
- **Date shifting:** The duplication dialog requires a new start date; the end date is derived from the original course duration and cannot be edited in the dialog. MicroLearning/GroupActivity schedules shift by the local calendar-day delta between old and new course start while preserving the Europe/Zurich wall-clock time across DST changes (`courseDuplication.ts:getCourseStartDayDelta`, `courseDuplication.ts:applyCourseStartDelta`). The dialog initially derives the group creation deadline from its original offset to the course start, then lets the lecturer override it before creating the copy (`apps/frontend-manage/src/components/courses/modals/CourseDuplicationModal.tsx:FormikNativeDateInput`).

## Gamification details

- Responses are stored as `QuestionResponse`/`QuestionResponseDetail` (`response.prisma`) with `totalPointsAwarded`, `totalXpAwarded`, `score`.
- Leaderboards: `LeaderboardEntry` with `LeaderboardType` `SESSION | COURSE`, updated via `stacks.ts:updateLeaderboardOnQuestionResponse`.
- `Achievement` (`gamification.prisma`) has `type` PARTICIPANT/GROUP/CLASS and `scope` GLOBAL/COURSE, with per-subject instance models; `Level` defines XP thresholds as a linked list; `Title` and `AwardEntry` complete the set.
- **Unmapped (verify in code before relying on it):** the exact trigger points for achievement awards, and the LiveQuiz bonus-point formula (time-decay multipliers).
