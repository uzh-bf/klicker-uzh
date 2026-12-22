---
type: Guide
title: Knowledge Bases
description: Knowledge-base resources, ingestion, graph builds, element generation, quota, deletion, and their operator settings.
timestamp: '2026-12-22'
tags:
  - backend
  - hatchet
  - ai
  - rag
---

# Knowledge bases

**A resource has two identities: the revision the lecturer wants and the revision that answers questions.** `resourceVersion` and `contentSha256` describe the latest operation. `activeResourceVersion` and `activeContentSha256` describe what is being served. A failed or running replacement never takes the old version offline, so "failed" and "available" can both be true.

A `KB` belongs to a lecturer and holds `KBResource` rows: uploaded files or public URLs. Two representations are derived from it, with separate lifecycles ([ADR 0009](./adr/0009-kb-owns-two-derived-projections.md)):

|               | Document search                     | Knowledge graph                                                  |
| ------------- | ----------------------------------- | ---------------------------------------------------------------- |
| Built by      | The external data-ingestion service | The external Catalyst graph workflow                             |
| Unit          | One resource                        | The whole knowledge base                                         |
| Used for      | Chat retrieval                      | Concept map, graph-assisted search, question and card generation |
| Lecturer cost | None                                | Semester graph quota                                             |
| Ledger        | `KBIngestionRun`                    | `KBGraphBuild`                                                   |

Klicker owns product state, authorization, quota and the user interface. Catalyst owns graph generation, FalkorDB and the graph archive ([ADR 0011](./adr/0011-catalyst-owns-knowledge-graph-runtime.md)). A failure of one representation never affects the other.

`KBChatbot` links a knowledge base to a chatbot, with at most one enabled link per chatbot. The chatbot's `KB` MCP rows are derived from it; see [Chat retrieval](./chat-retrieval-and-sources.md#knowledge-base-scope).

## Key points

- Document search and the knowledge graph are built from the same resources but succeed, fail and update independently.
- Klicker owns state, permissions and quota. External services do the processing.
- Graph builds and question generation reserve their cost first and settle it afterwards. An uncertain result keeps the reservation and is never sent again.
- When sources change, lecturers still see the old graph with a warning. Students' concept maps and graph-assisted search stop using it.
- Deleted and pending resources count toward the storage limit until cleanup is confirmed.
- A graph cannot be restored from its archive yet. Losing FalkorDB means rebuilding.

## Ingestion

Status moves `ADDED → QUEUED → PROCESSING → READY | FAILED`.

1. A mutation claims the resource, creates its run in the database, and enqueues `ingest-kb-resource` after the commit.
2. The worker fetches the exact bytes, checks the storage limit, and calls `POST /v1/resources`. A retry reuses the same version, digest and idempotency key.
3. The service reports back through the signed webhook `/api/webhooks/kb-ingestion`. `monitor-kb-ingestions` polls every five minutes as a fallback.
4. The resource becomes `READY` only when the active version and digest match the requested ones.

Invariants:

- Webhook and polling use the same guards on operation, version and digest. The first terminal state wins.
- An operation that never finishes fails with `KB_INGESTION_TIMEOUT` after six hours (`KB_INGESTION_TIMEOUT_SECONDS`).
- `resource.content_refreshed` is a platform event that changes only the serving identity. Status therefore resolves through the stored attempt, never through the newest ledger row.
- `ingestAllKbResources` reconciles the complete knowledge base, not the visible page, and skips current and running resources.
- Private blobs are exposed through the backend source gateway. No storage credential or SAS URL crosses the API.

**URLs** must be public HTTP(S) on port 80 or 443, without credentials, fragments or secret-like parameters. Each redirect hop is resolved and pinned to a public IPv4 address. **Files** may be PDF, TXT or MD up to 25 MiB; Markdown is stored as `text/plain`.

**Replacing a file** keeps the resource ID and queues the new version. The old answers stay available until success, but the old source file is deleted and cannot be restored. If queueing fails, the ordinary retry ingests the new file.

## Limits and deletion

A knowledge base holds up to 1000 resources and 500 MiB, unless an administrator sets `storageLimitMiB`. Pending uploads and deleted resources that are still being cleaned up count toward both limits. The UI must not present them as free space.

Deletion hides the item at once and cleans up in the background. The blob is deleted only after the external service confirms that nothing is served. `maintain-kb-resources` runs every 15 minutes and retries stuck dispatches, failed deletions and abandoned uploads (after 24 hours).

## Knowledge graphs

A graph needs the owner's `ai-beta` access and an opt-in per knowledge base. `activeGraphBuildId` is the single build slot, and `publishedGraphBuildId` names the graph being served.

- Each build pins a digest over the resources being served and writes to its own graph name. The published pointer moves only after a verified result, so readers never see a partial graph.
- **A provider status of `COMPLETED` is not a result.** Only the versioned terminal result publishes, after matching the build, owner, digest, artifact and metering.
- When sources change, the published graph becomes stale. Lecturers can still open it and see a warning. The student concept map rejects it, and chat falls back to ordinary search.
- If the sources change **during** a build, the result is charged but not published (`SUPERSEDED`). A failed build costs the lecturer nothing.
- GraphML exports are kept while the knowledge base exists and for 30 days after deletion ([ADR 0015](./adr/0015-graphml-follows-kb-lifecycle.md)).
- **Restoring a graph from its export is not implemented.** Losing FalkorDB means rebuilding every graph at the lecturer's cost, despite [ADR 0010](./adr/0010-graphml-archive-recovers-falkordb.md).
- With `KB.graphIncludesImportedContent`, a build requested by a lecturer also pins recordings and documents imported outside the resource list.

### Quota

Each build reserves its maximum cost before dispatch and settles the metered cost afterwards ([ADR 0013](./adr/0013-klicker-reserves-and-settles-graph-cost.md)). `KBGraphQuota` counts per lecturer and semester in integer minor units.

`NEEDS_HUMAN_REVIEW` means that Klicker cannot prove what the provider did, for example when a run was accepted but its ID was lost. The reservation stays, and nothing is dispatched again. After 15 minutes, a retry asks the provider. Only a definite "no run" releases the money.

Lowering the configured semester limit does not shrink a quota that was already granted.

### Scheduled preparation

`prepare-kb-graphs` runs every 15 minutes, but works only inside a nightly window. It builds the Standard tier for knowledge bases with an opt-in, an explicit subject and language, and course content whose graph is out of date. It waits for a quiet period after the last change, and spends the owner's quota under the owner's entitlement. Builds record `origin: SYSTEM`.

| Variable (`KB_GRAPH_AUTO_PREPARATION_…`) | Default         | Range                                        |
| ---------------------------------------- | --------------- | -------------------------------------------- |
| `QUIET_PERIOD_MINUTES`                   | 45              | 30–60                                        |
| `MAX_DEFERRAL_MINUTES`                   | 240             | quiet period–1440                            |
| `FAILURE_BACKOFF_MINUTES`                | 60              | 15–1440, doubled per failure up to 24 hours  |
| `MAX_CONSECUTIVE_FAILURES`               | 3               | 1–10                                         |
| `CONCURRENCY`                            | 2               | 1–50 active builds, lecturer builds included |
| `HEADROOM_MINOR_UNITS`                   | 0               | Quota kept free after the estimate           |
| `WINDOW`                                 | `22:00-06:00`   | May wrap midnight                            |
| `WINDOW_TIMEZONE`                        | `Europe/Zurich` | IANA name                                    |

An invalid window falls back to the default. Any other invalid value, or missing `KB_GRAPH_COST_*` settings, makes the sweep admit nothing and log the reason.

## Question and flashcard generation

Generation reads a published graph and is keyed to that build ([ADR 0017](./adr/0017-graph-build-ledger-is-canonical.md)). Results are drafts. Keeping a draft creates one ordinary `Element` and links it, so a retry cannot create a duplicate.

- Each dispatch reserves one fixed price from the same graph quota in `ElementGenerationSpend`. An uncertain outcome keeps the reservation, as for builds.
- The output language comes from the build's `domainPolicyLanguage`. An unknown language makes the build ineligible; only a legacy null means German.
- Graph artifacts always name sources `${resourceId}.md`. Evidence preparation must use that name instead of the original file name or URL.
- Completion inserts all drafts in one transaction, or none.
- A start names the knowledge base, the build and a fingerprint of what the lecturer saw. If that basis changed, the server rejects it with `KB_GRAPH_BASIS_CHANGED` instead of using a newer graph.
- **Asking for a new version of one question** runs a build with a single slot from data in PostgreSQL ([ADR 0057](./adr/0057-regeneration-inputs-live-in-the-database.md)). It works only with `ELEMENT_REVISION_WORKER_ENABLED=true` and a worker that supports it. Flashcards are not supported.

Explicit subject selection requires `KB_GRAPH_DOMAIN_CATALOG_REVISION` to match the deployed catalog. Without it, only the provider's default policy is available.

## Switches and settings

New work needs the actor's `ai-beta` flag. Reading, deletion, cleanup and work already accepted continue without it. See [Feature flags](./feature-flags.md).

The general worker has two additional deployment switches:

- `KB_INGESTION_WORKER_DISABLED=true` stops ingestion, deletion and polling. Close the feature flag first and let active operations drain.
- `KB_GRAPH_DISABLED=true` stops graph dispatch, monitoring and scheduled preparation. Published graphs stay available.

| Component      | Ingestion                                                                                    | Graph                                                                               |
| -------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| General worker | `KB_INGESTION_API_URL`, `KB_INGESTION_API_KEY`, `KB_SOURCE_GATEWAY_URL`                      | `KB_GRAPH_HATCHET_*`, `KB_GRAPH_TIMEOUT_SECONDS`, `KB_GRAPH_COST_*`, `GROWTHBOOK_*` |
| Backend        | `KB_SOURCE_GATEWAY_KEY`, `KB_WEBHOOK_SECRET`, `KB_WEBHOOK_PREVIOUS_SECRET` (during rotation) | `KB_GRAPH_COST_*` and the same graph settings                                       |

- A partial configuration fails the worker's startup. Put `KB_GRAPH_HATCHET_CLIENT_TOKEN` into the secret **before** you set `hatchet.kbGraph.workflowName`, or the worker stops for all jobs.
- Backend, chat and worker read published graphs through `KB_FALKORDB_HOST`, `KB_FALKORDB_PORT` and `KB_FALKORDB_TLS`.
- API keys, tokens, graph input URLs and SAS values never belong in ConfigMaps or logs.

## Lecturer UI

The reusable UI lives in `packages/kb-management`; the Manage app mounts it under `/resources/knowledgeBases`.

- A mutation and the refresh after it are separate outcomes. A failed refresh must not turn a successful change into an error (`refreshAfterMutation`).
- Show real states and no invented percentages. Localize stable error codes instead of showing platform messages.
- Say that deletion continues in the background, and that a replaced source file cannot be restored.
- Changing a chatbot's knowledge base applies to a published chatbot immediately, without a review. Both screens must warn about it.
- "Available" means that a resource has a serving revision, even while a newer one is processing or has failed.
- Show the estimate, the remaining quota and the resulting balance before a build. The server's reservation remains authoritative.
