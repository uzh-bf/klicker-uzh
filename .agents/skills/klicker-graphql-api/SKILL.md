---
name: klicker-graphql-api
description: Add or change a GraphQL query, mutation, subscription, or type in KlickerUZH end-to-end. Use when touching packages/graphql (Pothos schema, services, ops), wiring a frontend to new API data, choosing auth scopes/permissions for a field, or debugging Unauthorized/null results and persisted-query rejections.
---

# KlickerUZH GraphQL API Work

Facts (auth ladder, layering, error conventions): [docs/graphql-api-layer.md](../../../docs/graphql-api-layer.md). This skill is the build order. Reference feature: commit `ff61d9bc7` (#4951) — read its diff when unsure what a complete change looks like.

## Build order (one endpoint, end-to-end)

1. **Service function** — `packages/graphql/src/services/<area>.ts`. All logic, Prisma, Redis, pubSub here. Signature `(args, ctx: ContextWithUser) => …`. Errors: `GraphQLError` with `extensions.code` (grep `LIVE_QUIZ_PIN_INVALID` for the pattern) — not bare `Error`.
2. **Schema field** — `packages/graphql/src/schema/query.ts` / `mutation.ts` / `subscription.ts` (+ new object types in the area file). The resolver is a **one-liner** delegating to the service.
3. **Auth on the field** — always declare the role with `t.withAuth(...)`. For shareable aggregates represented by `PermissionCheck`, copy the existing composition exactly (real shape from `requestCourseDeletion` in `mutation.ts`; `withPermission` WRAPS the resolver):

   ```ts
   requestCourseDeletion: t.withAuth(asUser).field({
     // asUser | asParticipant | asUserFullAccess | asUserSessionExec | asUserOwner | asAdmin
     nullable: true,
     type: CourseDeletionRequestPayload,
     args: {
       id: t.arg.string({ required: true }),
       deleteDraftActivities: t.arg.boolean(),
     },
     resolve: withPermission(
       (args) => ({ courseId: args.id }), // -> PermissionCheck key for the target object
       DB.PermissionLevel.ADMIN, // READ | EXECUTE | WRITE | ADMIN, per operation severity
       async (_, args, ctx) => {
         const request = await CourseDeletionService.requestCourseDeletion(
           args,
           ctx
         )
         return { courseId: request.courseId }
       }
     ),
   })
   ```

   Participant-facing fields usually need only `t.withAuth(asParticipant)`. Note `withPermission` returns `null` on failure (client sees a null field, not an error) — don't "fix" that. Owner-only aggregates that have no `PermissionCheck` key, including `KB`, keep the role gate on the schema field and must resolve the persisted owner relation inside every service entry point. Do not invent a permission key or make an owner-only aggregate shareable only to reuse this wrapper.

   For participant course membership, check that the composite-key
   `Participation` row exists. Never use `Participation.isActive` as enrollment
   or access control: it is only the participant's course-leaderboard opt-in.
   Student MCP practice additionally requires the exact chatbot/course pair.

   Multi-object batch fields are the deliberate exception: `withPermission`
   accepts one object selector and can only return one nullable field. Protect
   the batch with the appropriate `t.withAuth(...)` scope, then have the service
   load a bounded set of unique objects, check every object's permission, and
   return explicit per-object outcomes. Never infer permission for the whole
   batch from one selected object.

   Capability-gated reads await the fail-closed feature check after the auth scope
   and before the protected data query (`lib/featureFlags.ts:isFeatureFlagEnabled`);
   the helper reads the trusted beta preference once per request.
   Return `null` when the flag is off, keep authorization errors unchanged, and
   never gate administrative mutations with a visibility flag (see
   `services/chatAccountUsage.ts` for the pattern).

   Answer-bearing fields require defense in depth: use the exact object-level
   `OWNER` gate in the schema and repeat the exact-owner predicate in the
   service query. UI visibility is not authorization.

   Escape Room participant mutations accept exactly one activity target and the action payload. Routed Group Activity calls also carry the selected `groupId`; treat it as resource identity, not authorization, and verify the activity-course match plus authenticated membership. Live Quiz calls carry `elementBlockId`, which must resolve to the active block of the owning quiz. Resolve ownership, the current attempt/stage, timer, lockout, and preview authority from server state; never accept client-provided ownership or progression flags. Group decisions must recheck membership and use one serializable transaction for the exact answer set, aggregate results, and completion or lockout. Live Quiz answers must pass the synchronous response API gate before Hatchet delivery; block closure must reject new slots and drain in-flight grading plus pending accepted events before aggregation.

4. **Arg validation** — Zod plugin `validate:` on args (email/regex/length examples in `mutation.ts`).
   For activity element inputs, validate the resolved new, retained, and duplicated element types in the service before any write. Template instantiation is a separate input path and needs the same fail-closed check. QR Scan is valid only inside Escape Room activities or Live Quiz Escape Room blocks. Group Escape Room authoring also requires at least one answerable instance and a sample solution for every answerable non-QR instance; Live Quiz Escape Room blocks reject unsupported element types and assessment mode.
5. **Client op** — new file `packages/graphql/src/graphql/ops/<Prefix><Name>.graphql`; prefix `Q`/`M`/`S`/`F` matches the kind. Reuse `F*` fragments where they exist.
6. **Codegen — never skip:**

   ```bash
   pnpm --filter @klicker-uzh/graphql generate
   ```

   Commit the handwritten operation/schema sources and the regenerated `src/public/schema.graphql` snapshot. `src/ops.ts` and `src/public/{client,server}.json` are ignored build outputs; package builds regenerate them before Rollup. Stale `server.json` = persisted-query rejection in prod modes; stale `ops.ts` = frontend typecheck failure.

   For rolling-deployment compatibility, do not mutate an operation document
   already used by a deployed frontend when adding fields or variables. Add a
   newly named operation for the updated client and retain the original file so
   its persisted hash remains in `server.json`.

7. **Frontend wiring** — `import { <Name>Document } from '@klicker-uzh/graphql/dist/ops'`; `useQuery`/`useMutation` (+ `refetchQueries`) per [docs/frontend-conventions.md](../../../docs/frontend-conventions.md).
8. **Tests** — run `pnpm --filter @klicker-uzh/graphql test` inside the provisioned self-contained environment with marked disposable Postgres, Redis and Hatchet. The legacy `test:local` helper is disabled because it deletes shared volumes. Route further via `klicker-testing-verification`.

Do not nest full history under a frequently polled parent list. The KB detail query loads only each resource's latest run; the separate owner-checked history query returns at most the five newest runs and is called on expansion.

Every lecturer KB service query and mutation must start with `assertManageAiEnabled(ctx)`, which requires the GrowthBook `ai-beta` flag and reads the current `User.aiFeaturesEnabled` entitlement instead of trusting a JWT claim. Knowledge Base and generation operations retain this approval gate. Chatbot authoring instead requires the database beta preference, `ai-beta`, Catalyst, and an allowed login scope; publication and model usage additionally require `User.aiFeaturesEnabled`. Participant `courseChatbots` queries and worker-only KB settlement do not use the lecturer gate. Apply the separate `assertKbIngestionEnabled()` kill switch only to upload-ticket issue, URL-resource creation, and Ingest/Retry/Re-ingest; reads, confirmation, deletion, and chatbot binding must stay available while ingestion is disabled.

Knowledge-graph mutations add a distinct `KB_GRAPH_DISABLED` generation switch and require the persisted per-KB `knowledgeGraphEnabled` opt-in. Before dispatch, reserve the configured estimate in the owner-semester `KBGraphQuota`; recheck the complete reservation and linked quota identity at the worker effect boundary; claim `dispatchClaimedAt` before the provider call; and hold an accepted-but-uncorrelated run instead of retrying an ambiguous external effect. Keep its reservation and active KB build slot fenced until recovery, cancellation, settlement, or manual resolution, and refuse a rebuild mutation that would start a second external run. Expose cost and quota state without credentials. Provider status is not a GraphQL success proof: wire a versioned terminal result through `settleKbKnowledgeGraphResult`, validate build/KB/owner/run/digest/artifact/currency/bounded-counter/metering identity, settle valid metered non-success results without publication, and let `KBGraphBuild.costStatus` make settlement idempotent. The production backend and general worker explicitly pass `getKBGraphTerminalResult` and `settleKbKnowledgeGraphResult` into `prepareHatchetTasks`; both adapters are required for the supported runtime composition. A timed-out success requires locked no-newer-build and current-digest reconciliation before publication; stale or superseded late results settle without publication. The config query selects the newest graph attempt for lifecycle and cost fields, while it resolves `isStale` only from a verified successful published build, so a held or charged rebuild remains visible without changing the served pointer. Report persisted quota currency/limit drift as unavailable and keep historical build-cost currency separate from quota display.

Generated-element review persists one lecturer intent through `keepGeneratedElementDraft`: validate an owned terminal draft and its revision, create the ordinary Element through the canonical manipulation service, and link the accepted draft in the same database transaction. Carry assessment choice IDs beside the ordinary Element options so generated-draft identity survives reorder, deletion, and replacement without adding IDs to persisted Element options. A retry with the consumed revision returns the existing link; another stale revision fails. Keep the generated type fixed, preserve Flashcard card-type metadata, and expose pinned source title, kind, and URL on the build so citation pages resolve to the original resource. Retain `saveGeneratedElements` only for legacy accepted-but-unsaved recovery.

KB/chatbot attach and detach must lock both owner rows, replace the enabled link atomically, and reconcile only the `tutor` and `explainer` KB MCP configurations. Do not expose a configuration without the matching scoped-retrieval runtime support.

KB child creation and deletion share a KB-first lock order. Upload-ticket issue, confirmation, URL creation, resource deletion, and whole-KB deletion must require a live parent under that lock. Deletion keeps hidden tombstones and queues the external operation after commit; queue failure must remain hidden and retryable.

KB resource-count and byte quotas use that same parent lock. Reserve unknown-size URL resources at the full 25 MiB source limit until the worker records their measured size. Return stable GraphQL codes for quota and ticket mismatches, and derive every ingestion `kb_id` from the persisted owner-checked KB/resource relationship rather than client-supplied scope text.

The source gateway is system-to-system, not caller-owner authorization: one `KB_SOURCE_GATEWAY_KEY` may fetch any owner's exact eligible BLOB resource. Keep the non-tombstoned BLOB/digest/QUEUED-or-PROCESSING database predicate ahead of Blob Storage access, derive the container from the persisted owner relation, and never describe the shared key as tenant-scoped.

For scalable KB lists, use the existing owner/filter-bound opaque keyset connections: `(updatedAt, id)` for KBs and immutable `(createdAt, id)` for resources, both descending, bounded to 50. Do not reintroduce the former unbounded `getUserKbs` or nested `KB.resources` fields. Keep exact metrics derived with grouped queries, keep full run history in its separate five-row query, filter resources by their latest ingestion-run status, and reset cursors when normalized search/type/status filters change.

Bulk resource deletion accepts at most 50 unique ids from one owned KB. Lock the parent then sorted children, reject the selection atomically for missing/foreign/active rows, create one fenced delete run per row before commit, and treat post-commit task dispatches independently.

For pagination changes, test both finite `take`/`skip` values and omitted
values in the service, and verify that the generated operation variables and
public schema make the arguments optional. Do not emulate an unbounded query
with a large numeric limit.

## Subscriptions (extra steps)

Publish from the service (`ctx.pubSub.publish('<topic>', payload)`), subscribe in `subscription.ts` with a `filter` on the target id (template: `feedbackCreated`), consume with `subscribeToMore` + the generated `S*Document`.

## Debugging quick table

| Symptom                              | Likely cause                                                                    |
| ------------------------------------ | ------------------------------------------------------------------------------- |
| `Unauthorized` GraphQLError          | layer-1 scope object mismatch (wrong role/scope for the caller)                 |
| Field silently `null` for a lecturer | layer-2 `withPermission` failed (no ownership/grant at that `PermissionLevel`)  |
| Op works in dev, rejected deployed   | package build did not regenerate `server.json` (step 6)                         |
| Frontend can't find `*Document`      | codegen not run after adding the op                                             |
| Mutation fails `workflow not found`  | Hatchet worker missing → `klicker-environment-doctor` check 7                   |
| Question evidence source is rejected | native graph snapshots must use the provider's `${resourceId}.md` artifact name |
