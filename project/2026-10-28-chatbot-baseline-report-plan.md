# Test one lecturer example in Klicker with a native Langfuse judge

## Decision — 4 December 2026

A lecturer opens an approved, sourced response example and clicks **Test this
example**. Klicker runs one fresh chatbot turn and displays the answer and
source links beside the lecturer’s reference. Langfuse assesses that answer
asynchronously. The lecturer can read the answer immediately, reload it during
an outage, and later see an advisory verdict and explanation on the same Klicker
screen. Only a new explicit test can start another chatbot turn.

This replaces the draft’s full-report design and the proposed Langfuse dataset
experiment. One example, one turn and one native observation evaluator are
sufficient for this pilot. Dataset publication, batch runs, comparisons across
runs, automated example generation and a Klicker judge are outside this change.
Normal chat still uses the current approved examples as skills. The test
withholds all example content from its target.
[Run-scoped example roles](../docs/adr/0028-one-response-example-set-has-run-scoped-roles.md)

## What to keep and cut in draft PR #6765

- **Klicker owns the test and the answer.** Reuse the existing response-example
  review screen, owner authorization, scoped target execution, BASE ledger,
  retrieval limits and citation checks. Replace the set-wide start/report and
  per-case iteration with one owner-scoped start/read for a selected example.
  Reuse the current worker if needed for asynchronous delivery. Remove its judge
  dispatch, judge-stage charging and batch scheduling.
- **Keep one latest test per example locally.** Record an opaque test ID, owning
  example/chatbot, pinned question, mode, reference and safe citation
  identities, configuration identity, actual Markdown answer and citations, and
  delivery and assessment state. Cache a verified verdict and rationale when
  available. The answer and reference must survive reload without Langfuse.
  Reuse this record for delivery and correlation; avoid a second results store
  or a generic outbox. Replacing a test fences old writes and preserves
  accounting. Example edits take effect in normal chat immediately and identify
  an older result as stale.
- **Langfuse owns judging.** Use a dedicated evaluation observation and a native
  LLM-as-a-Judge rule scoped to its project and observation name. The judge uses
  the configured base model. For this pilot, the target uses the lecturer’s BASE
  allowance and native judging is a platform evaluation cost. The local proof
  uses deterministic model transports and incurs no paid calls.

## One request from click to verdict

1. **Start and admit.** Resolve current ownership and eligibility from Klicker
   on the server. Deny revoked access, stale source/KB scope or unavailable BASE
   allowance before dispatch. Repeated clicks with the same request identity
   return the same test. Pin the selected reference for judging. The signed
   target loads only the question, saved mode and authorized chatbot
   configuration. Keep the empty example-skill projection, normal tool schema,
   retrieval and citation behavior. Neither expected answer nor expected source
   hints enter the target prompt, tool results, cache or model metadata.
2. **Save before export.** Persist the completed target answer, its actual
   source references and the pending assessment locally before any Langfuse
   call. Settle authoritative target usage once using the existing operation
   identity. Preserve the existing hold on uncertain dispatched usage. A worker
   crash or duplicate request must not reissue a target of unknown outcome.
   Return the saved answer to Manage independently of delivery. A target failure
   is shown as a target failure, separate from an unavailable assessment.
3. **Deliver and judge.** Server-side, send one dedicated root observation keyed
   by the test ID, with the question as input, actual answer as output and
   pinned reference in an explicit evaluator metadata field. Map those fields in
   one native rule with full sampling for these tests only. Send only
   allowlisted evaluation content. Exclude student conversations, raw tool
   output, credentials and source documents. Keep existing participant telemetry
   metadata-only. The rule produces a categorical verdict and short rationale.
   Without passages, the judge assesses the answer against the reference;
   citation checks establish structural validity only.
4. **Read in Klicker.** The browser requests only the Klicker test resource.
   Each read verifies current ownership. Only the server resolves Langfuse IDs;
   it accepts a score matching the test observation and designated evaluator,
   valid verdict and rationale. A late result for an older test cannot overwrite
   a newer one. Pending, unavailable and unassessed never appear as a pass.
   Neither Langfuse accounts, links nor keys are part of the lecturer journey.

## When Langfuse is down

| Failure                                                                                        | Lecturer experience and recovery                                                                                                                                                                                                                                                                                |
| ---------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Disabled, unreachable or rejecting credentials before the click                                | Klicker still runs the eligible turn once and shows its locally saved answer and sources. The assessment is unavailable or pending. Optional evaluation configuration cannot prevent application startup, readiness, chat, preview, editing or approval.                                                        |
| Timeout or lost acknowledgement during export                                                  | Keep the answer. Reconcile by the same observation and test identity with bounded reads/backoff. Retry delivery only after the disposable integration proves it cannot invoke the judge twice, or after a proven pre-send failure. If acceptance is ambiguous, leave the test unassessed rather than replay it. |
| Langfuse accepted the observation but the judge is delayed, fails, or score readback times out | Show the saved answer immediately, retain any previously verified assessment, and distinguish waiting from unavailable. Refresh only reads status. A bounded worker reconciliation may retrieve the original score after recovery. Never call either model to repair a missing score.                           |

Use short, bounded remote attempts outside the lecturer request path. Give a
status refresh a three-second ceiling, with the local result available
independently. A missing score after the test deadline is unassessed and remains
identifiable for late readback. Keep export/read failures isolated to
evaluation, with content-free diagnostics keyed by an opaque test identity.

## Delivery and acceptance

**Slice A, native judge capability.** Step 1 is the integration owner's stop
gate. Proceed to Slice B only when the actual evaluator runs in disposable
Langfuse and its verdict and rationale can be attributed to the correct
observation. If safe redelivery is unproved, select the documented read-only
reconciliation policy. If execution or attribution is unproved, keep the draft
intact and report the gap.

**Slice B, single example in Klicker.** The PR owner delivers steps 2–5 as one
vertical change. Finish only after both browser journeys and the double-spend
checks pass. A blocked browser or unavailable real evaluator leaves the proof
open.

1. **Prove the native contract before removing the draft report path.** Run a
   disposable Langfuse server and worker matching the intended deployment,
   backed by a synthetic project, one native evaluation rule and a
   deterministic, OpenAI-compatible base-model transport. Send a single
   synthetic observation. Verify its field mapping, actual judge invocation,
   rubric verdict and rationale via authenticated score readback by observation
   ID. Submit the same delivery identity through a lost-acknowledgement scenario
   and count actual judge calls. If rule execution, score attribution or safe
   repeat delivery differs on that version, record what is supported. Ambiguous
   delivery can stay unassessed; inability to run or read the native judge
   blocks this integration.
   [Native evaluator rules](https://langfuse.com/docs/evaluation/evaluation-methods/llm-as-a-judge)
   ·
   [Scores API](https://langfuse.com/docs/api-and-data-platform/features/public-api)
2. **Narrow the draft in place.** Adapt the existing
   [baseline service](../packages/graphql/src/services/responseExampleBaseline.ts),
   [Chat target](../apps/chat/src/lib/server/responseExampleBaseline.ts),
   [accounting](../packages/graphql/src/services/responseExampleBaselineAccounting.ts)
   and
   [Manage component](../apps/frontend-manage/src/components/resources/chatbots/ChatbotResponseExampleBaseline.tsx).
   Reduce the unmerged schema, migration and analytics mirror to the latest
   single-example test and necessary accounting state. Check migration
   provenance and shared deployment state before replacing migration history.
   Keep the normal preview, capture and skill paths independent of evaluation
   availability.
3. **Run a real browser journey with one example.** Use real Manage, GraphQL,
   disposable PostgreSQL, signed Chat execution and the real Langfuse
   rule/worker and score API. Stub only model and retrieval transports. A
   lecturer approves one sourced example and tests it in Klicker. Make the
   target return a deliberately incorrect, cited answer. Assert the target never
   saw a reference marker, the native judge received both answers, Klicker
   showed the saved answer followed by “Needs attention” and the rationale, and
   reload reproduced the same result. Count one target dispatch, one target
   settlement, one native judge call and zero Klicker judge calls. Owner B
   cannot start or read A’s test. Network capture must show no browser calls to
   Langfuse. Extend the existing
   [native Chromium journey](../playwright/native-evaluation/response-example.spec.ts).
4. **Repeat the journey with the dependency unavailable.** Start Langfuse
   offline and run the same synthetic example as a new explicit test. Confirm
   the answer renders and survives reload and a Klicker worker restart. While
   disconnected, exercise participant chat, owner preview/capture and
   editing/approval; verify normal skill search sees the edit. Restore Langfuse
   and reconcile the saved answer against the pinned reference. Count zero
   additional target calls or charges. Exercise accepted-write/lost-ack and
   score-read failure at the service boundary. Assert no duplicate judge
   execution, false pass or stale overwrite.
5. **Finish the source proof.** Record exact versions, redacted identifiers and
   invocation counts, browser success/outage screenshots and applicable
   migration, type, build and CI checks. Independently review authorization,
   reference isolation, native rule scoping and retry/accounting behavior. Stop
   the disposable runtime. Paid model quality, real lecturer content,
   provisioning, deployment, activation and merge require separate authority.

### Files and test coverage

Change the existing
[chat schema](../packages/prisma/src/prisma/schema/chat.prisma) and
[user relations](../packages/prisma/src/prisma/schema/user.prisma), their
[chat](../apps/analytics/prisma/schema/chat.prisma) and
[user](../apps/analytics/prisma/schema/user.prisma) analytics mirrors, and the
[draft migration](../packages/prisma/src/prisma/schema/migrations/20261028210000_response_example_baseline/migration.sql).
Extend the existing worker and GraphQL read/start operations. The only new
boundary needed is a server-only observation writer/score reader and its
disposable contract test. Use the existing baseline service module unless
sharing the adapter between worker and API warrants a separate file.

| Risk                                         | Test obligation     | Observable proof                                                                                                                                                                                                                                                                                      |
| -------------------------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Native judge execution and attribution       | add new             | Disposable Langfuse contract test counts native judge calls, checks mapped inputs and reads the linked verdict and rationale.                                                                                                                                                                         |
| Ownership, replacement and delivery loss     | replace/consolidate | Adapt the set-wide cases in the [service suite](../packages/graphql/test/responseExampleBaseline.test.ts) to a single example, lost acknowledgements, access revocation and stale result writes. Recheck entitlement to export if ownership or example availability changes before deferred delivery. |
| Reference exposure or duplicate target spend | extend existing     | The [Chat](../apps/chat/test/response-example-baseline.test.ts) and [accounting](../packages/graphql/test/responseExampleBaselineAccounting.test.ts) tests inspect the target request and count operations on restart, refresh and redelivery.                                                        |
| Lecturer workflow and outage isolation       | extend existing     | The Chromium journey above verifies a wrong answer and native score, then the locally saved answer during a real disconnect.                                                                                                                                                                          |

## Progress

On 4 December the owner approved execution through a verified draft. Slice A
passed on a disposable Langfuse 4.70.1 web and worker pair, matching the chart's
application version. The native rule called a deterministic OpenAI-compatible
transport with the synthetic question, actual answer and pinned reference. An
authenticated v3 score read returned the categorical verdict and rationale bound
to the expected evaluator, rule, trace and observation. Re-exporting the same
identity invoked the judge again while the reader still saw one score. After
an ambiguous submission only score reads are safe. This qualifies protocol and
outage behavior, without a paid model quality claim.

The [draft PR](https://github.com/uzh-bf/klicker-uzh/pull/6765) targets
`v3-ai`. The implementation now stores the latest test for one selected
example. The signed turn checks current authorization and charges target usage.
The worker sends the saved pair to the native rule. Manage reads the answer and
assessment from Klicker.

Chromium ran the complete lecturer journey against production builds and the
disposable evaluator. Each of two explicit tests produced one target turn,
one target settlement and one native judge invocation. The target received the
question and scoped retrieval results. Only the judge received the pinned
reference. A second owner could neither read nor start the test.

During the disconnect, the lecturer could reload the saved answer and sources,
capture a new preview answer, edit and approve the example, and find the edit
through the ordinary example skill. The participant chat also answered a
question. After recovery the original test received its verdict without a new
target turn or charge. A separate stop/start of the isolated Klicker workspace
preserved the same test identity and answer checksum with Langfuse offline.
The [reproduction instructions](../playwright/native-evaluation/README.md)
describe the deterministic transports and rule configuration.

The production Playwright profile built all 20 tasks. All 42 workspace checks
and seven lint tasks passed. The 225 migrations applied to a separate empty
PostgreSQL instance. The 20 service, accounting and delivery regressions passed
there with the repository's normal disposable-database guard. The focused Chat
target suite passed all 14 cases.
