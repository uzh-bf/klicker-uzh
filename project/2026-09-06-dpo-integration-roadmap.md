# DPO integration roadmap

## Current direction — 31 December 2026

The account notices, stored choices and profile settings have shipped. The next release covers registered and guest chat onboarding (#6249) and lecturer material confirmations (#6282). Both remain drafts for review. The fourteen lecturer setup layers are already on `v3-ai`.

The [completion plan](./2026-09-19-dpo-first-release-completion-plan.md) tracks the source revisions and acceptance checks. [This roadmap (#6227)](https://github.com/uzh-bf/klicker-uzh/pull/6227) targets `v3`. [Private points (#6257)](https://github.com/uzh-bf/klicker-uzh/pull/6257) targets `v3-ai`. Both are ready for review. ClickUp remains the product tracker. Keep real-environment evidence private.

## Delivery order and ownership

| Order                       | Owner / package                                          | Completion boundary                                                                                                                                                             |
| --------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Parallel acceptance         | DPO/release owner, R0                                    | Authorized hosted account journeys, processing containment and purpose/provenance reconciliation; private evidence for real environments.                                       |
| Next user-facing milestone  | R1 / #6249                                               | Validate registered, guest and assessment entry, renewal and settings. A competing submission must show the stored choices and require fresh acknowledgement before continuing. |
| Coordinated KB milestone    | DPO task, R2 / #6282, with existing lecturer-setup owner | Confirmation before batch transfer, per-file provenance, URL/replacement enforcement, preserved automatic ingestion and combined synthetic retrieval proof.                     |
| Further work                | R3–R5 / #6253, #6258, #6267, #6257                       | Release audited exports, verify withdrawal and eligibility before enabling LA, and preserve private scores with all-member group averages.                                      |
| Separate release/activation | Release owner after named authority                      | Qualify the actual selected staging candidate, verify synthetic journeys, then prepare production. Optional activation and cleanup retain their own conditions.                 |

## Lecturer KB/setup alignment

The November 1 merges brought these fourteen setup layers into `v3-ai`.

`#6254 → #6255 → #6259 → #6260 → #6261 → #6290 → #6298 → #6300 → #6301 → #6302 → #6362 → #6366 → #6367 → #6625`.

This stack owns simplified chatbot management, automatic ingestion, multiple-file upload, KB subject/language settings, chatbot materials and readiness, graph/question preparation, and consolidated setup. Narrower ingestion failure explanations (#6381), separation of ingestion and graph workflows (#6460), and graph presentation improvements have merged.

#6282 uses the merged batch workflow. Require rights and personal-data confirmations for the selected material before reservation. Retain the version and both confirmation times through URL creation, uploads and replacement. Preserve automatic ingestion and reuse a transferred blob when retrying an uncertain confirmation. See the [R2 contract](./2026-09-19-dpo-first-release-completion-plan.md#r2--kb-confirmations-coordinated-with-lecturer-setup).

Retain the existing PR owners and topology while reconciling shared source. Integrate the confirmations directly with the published lecturer workflow on the KB draft. Separate green checks do not prove the combined boundary. Changed-audience use-time renewal and bulk reprocessing remain outside this transfer milestone.

## Other in-flight boundaries

- The tutor personalization drafts #7050, #7054 and #7061 build on #6249. Coordinate the landing order with their owner before merging the chat notice. Keep personalization separate from both research and LA. ADR 0058 in the personalization branch still requires controller approval before activation.
- Assessment transcript work in #6913 builds on the receipt migration in #6253. Preserve its schema when refreshing the base. The current download checks cover assessment CSV and research response JSON. Transcript archives and media remain separate.

- Chat's code/practice workspace, onboarding and guest-conversation work overlap the notice entry points. Preserve identity resolution and account/bot disclaimer composition. The merged browser-local document-sharing reminder supplements the account notice; reconcile extracted text, visual summaries and provider transmission with the approved policy wording.
- The older chatbot evaluation exporter #5302 lacks research-choice filtering; it must not become a parallel research release path. Assessment exports remain operational and independent of optional-purpose refusal.
- The older LA dashboard #5629 still contains individual student rows. Remove that output before delivering the agreed group-only lecturer reports. LA activation still requires course controls, writer fencing, protected reads and derivative reconciliation.
- Private-point retention must integrate with gamification and response-scoring work while retaining every group member in the denominator. Student docs #6428 retain their existing owner and describe actual feature availability.

## Binding decisions

- Research and LA are independent. Research displays allowed initially; LA requires explicit choice. Defaults without choice metadata are incomplete. Both refusals permit ordinary/assessment use after mandatory acknowledgement. Renewal preserves existing choices.
- Normal and assessment accounts are intentionally separate. Assessment notices retain normal data categories plus identity, detailed answers/results, audit logs, authorized access and self-deletion restrictions. Add no account linking or auth redesign.
- Persisted chat guests receive a simplified policy notice and both choices. Preserve persona scope and current identity resolution; do not treat them as unpersisted anonymous live-quiz participants. Account policy and bot disclaimer remain independent.
- ADMINs may download attested research data without a human approval workflow. Free text/transcripts are permitted in principle; the precise media envelope still needs a ruling. Research and assessment exports have different purposes and eligibility.
- Gamification group averages include all members. `Participation.isActive` controls leaderboard publication, not enrollment, security or LA consent.
- KB material must contain no personal data. Clarify with the DPO whether the published author byline of a source may be retained for attribution in the knowledge base and chatbot answers. Until clarified, the notice includes no byline exception.

The 21 December comparison applied the tracked changes in the supplied German DPO documents. All 22 substantive signup and assessment paragraphs and all 26 export text items matched after normalizing formatting and whitespace. The policy has three editorial corrections (`TEILEHMENDE` → `TEILNEHMENDE`, `mit besondere` → `mit besonderen`, `verwendete` → `verwendet`). The KB confirmations follow the separate material-transfer decision. Keep the source documents out of public Git.

## Preserved work and migration reconciliation

| Existing vehicle                                                                                                                                                               | Disposition                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [#5970 — notice foundation](https://github.com/uzh-bf/klicker-uzh/pull/5970)                                                                                                   | Merged and deployed; canonical source for participant acceptance and the four foundation migrations.                                                                                               |
| [#5819 — broad core DPO draft](https://github.com/uzh-bf/klicker-uzh/pull/5819), head `c33710988f`                                                                             | Preserve exports, retained points and withdrawal implementation as reference. Port bounded missing deltas; do not bulk-merge old consent schema.                                                   |
| [#5825 — broad AI DPO draft](https://github.com/uzh-bf/klicker-uzh/pull/5825), head `28c1749f03`                                                                               | Preserve KB bindings, old chat adapters and nine-family provenance. Reconcile current auth/KB/history, empty-scope retirement and deployed schema before reuse.                                    |
| [#5797 — prototype/reference package](https://github.com/uzh-bf/klicker-uzh/pull/5797) and [#5923 — earlier onboarding draft](https://github.com/uzh-bf/klicker-uzh/pull/5923) | Historical reference; neither is an additional prerequisite to recreate shipped onboarding. Harvest any uncovered acceptance case before proposing closure.                                        |
| Earlier consent/LA stack: #5569, #5590, #5595, #5413, #5611, #5629                                                                                                             | Consent foundation overlaps shipped work; LA contracts/coordinator/reports need explicit per-operation mapping. Do not merge old migrations blindly. Retargeting/closure needs separate authority. |

Applied migration identities are immutable. Generate only genuinely missing deltas, verify schema equivalence and upgrade from alpha.81, and retain intentional custom audit SQL/concurrent indexes. Keep account-deletion cascade semantics. Application rollback keeps choices and audit rows but must also preserve effective processing containment; an older image alone is not a consent-safe rollback guarantee.

## Integration and release route

The `v3-adaptive-learning` syncs [#7174](https://github.com/uzh-bf/klicker-uzh/pull/7174), [#7234](https://github.com/uzh-bf/klicker-uzh/pull/7234) and [#7267](https://github.com/uzh-bf/klicker-uzh/pull/7267) have merged. Recheck `STG_SOURCE_BRANCH` and the required branch sequence before promotion. Preserve merge commits at each integration step. Verify the selected revision and migrations on staging, then run the synthetic account, chat and KB journeys before a separate production decision.

As of 31 December, `v3-adaptive-learning` at [`513bd49636`](https://github.com/uzh-bf/klicker-uzh/commit/513bd49636fc2ef5ed1314ce9129feeefaa76959) includes the `v3-ai` base `4ac10307c1`. The sync cleared the 26 earlier conflicts between those branches. Separate local merge previews show what remains for each candidate.

- Chat `a254b24b34` conflicts in `apps/chat/src/lib/server/apiGuards.ts`. Keep both the route logger and the chat options at each call site. Only notice completion may allow incomplete choices. Test registered, guest and embedded sessions, rejected tokens and protected routes.
- KB confirmations `c6bf18d22b` merge cleanly in isolation. Verify the migration, lecturer confirmation and scoped retrieval on the combined candidate.
- The private points revision `c7f2f2dfd8` conflicts in four GraphQL services. Preserve balances in `courses.ts`, the enrollment, group and instance lock order in `groups.ts`, batched awards in `liveQuizzes.ts` and submission safeguards in `stacks.ts`. Repeat the classroom checks after resolving these conflicts on the release candidate.

Each release needs current source checks/review, named merge authority, staging candidate qualification and synthetic acceptance, then separately authorized production delivery and verification. Use repository release scripts and preserve saved choices/audit data during rollback. Optional processing activation, retained-data cleanup and extended export/use-time contracts remain separately bounded.

## Progress and continuation

**Historical October 26 checkpoint.** Chat publishes `bbe7c278aadf`; withdrawal publishes `db5bb0f38817`, both integrated with `v3-ai` at `c86162dd7869`. Their normal checks and full builds pass. Chat’s revised registered/guest journeys pass with 38 inspected DE/EN desktop/mobile notice, settings and guest-hint captures; all 38 render in the public draft, while exact-head hosted checks remain pending. Withdrawal has nine passing PostgreSQL cases, including durable empty-set completion, rollback, safe repetition and failure isolation that cannot starve later requests. Its draft is updated; hosted and released-worker proof remain separate. The four other application candidates retain staged integrations and scoped source checks only. The combined DPO/lecturer KB candidate preserves batch retry and automatic ingestion but still needs regeneration, database, browser and retrieval acceptance. Export endpoint cases are prepared but unexecuted. Docker address-pool capacity still blocks those remaining runtimes; exact recovery authority remains pending. Both runtimes are stopped with fresh provider proof and zero exact routes. Chat automated review is separately blocked by unsupported expression context in the pinned review controller; required CI remains queued/running. Withdrawal review adds synthetic lookup/lock-duration proof and bounded privacy-safe failure diagnostics before worker release. The completion plan owns detailed acceptance and the next executable sequence. These results do not establish deployment or optional LA activation.

**December 1.** Chat #6249 and KB #6282 integrate `v3-ai` through `0e34f0886b79`. All 12 registered and persisted-guest chat journeys passed. The dedicated assessment deployment passed a routed sign-in with the local edu-ID issuer. The PWA and chat displayed the assessment notices, and changes to both settings survived reload and matched the participant record. KB admission binds both lecturer confirmations to the displayed notice version. The 93 PostgreSQL tests passed, and the lecturer browser journeys cover URL entry, replacement and fresh confirmation on batch retry. On December 2, a task-local Devsy fix preserved the app container and database through the connected profile transition. The lecturer uploaded the same synthetic file to a fresh KB. Version 1 became ready with a serving digest matching the file. A signed search scoped to that KB returned the source sentence, filename, resource ID and marker from a question that omitted the marker. Earlier failed attempts retain their separate receipts. Greptile returned 5/5 with no findings for chat `6dbd99b72b` and KB `6a155e3885`. The [completion plan](2026-09-19-dpo-first-release-completion-plan.md#active-execution-checkpoint) records the passing hosted checks, the local runtime qualification and later rollout decisions.

**December 17.** Both drafts include `v3-ai` through `f227133884` and passed all nine required checks. Chat `a254b24b34` explains conflicting submissions before continuing. KB `c6bf18d22b` isolates the URL test from worker timing and recovers completed replacements after ingestion is disabled. See [the execution checkpoint](./2026-09-19-dpo-first-release-completion-plan.md#active-execution-checkpoint) for verification and staging acceptance.

**21 December.** All six drafts combine locally on `f227133884`. The two performance follow-ups batch quiz completion and allow classroom XP updates during withdrawal cleanup. At that point #6257 was awaiting a comparison under classroom load. The [execution checkpoint](./2026-09-19-dpo-first-release-completion-plan.md#active-execution-checkpoint) records the two-file ingestion and retrieval check, mobile dialogs, synthetic database, download and scoring tests, and remaining review items. Review chat and KB first. Keep the release decision separate from later exports, optional analytics and leaderboard changes.

**27 December.** [Private points #6257](https://github.com/uzh-bf/klicker-uzh/pull/6257) includes `v3-ai` through `1a06e3114e`. Its scoring follow-up reached `bfbfee2a4d`. Course and stack checks protect awards, group updates use a consistent lock order, and a limit on concurrent practice submissions helps preserve database capacity for other requests. The live response path remains independent of optional choices. [Classroom reliability #7272](https://github.com/uzh-bf/klicker-uzh/pull/7272) and the [simulator #7265](https://github.com/uzh-bf/klicker-uzh/pull/7265) remain separate drafts. See the [tested revisions and remaining checks](./2026-09-19-dpo-first-release-completion-plan.md#active-execution-checkpoint).

**29 December.** [#6257](https://github.com/uzh-bf/klicker-uzh/pull/6257) now guards one microlearning attempt per enrolled student and stack. In the [two-question service test](./2026-09-19-dpo-first-release-completion-plan.md#active-execution-checkpoint), 501 students each submitted twice. Each student received one accepted attempt. Practice retries and live vote collection remain separate.

**30 December.** [Greptile Plus](https://github.com/uzh-bf/klicker-uzh/pull/6257#issuecomment-7903835658) reviewed `a602ab0297` and confirmed the fix for duplicate microlearning attempts. All nine required checks passed. The [completion plan](./2026-09-19-dpo-first-release-completion-plan.md#active-execution-checkpoint) records why the GraphQL services retain their relative import.

**31 December.** [Private points `4da0227361`](https://github.com/uzh-bf/klicker-uzh/commit/4da0227361ca4b907d91e820785e07e05279dee2) integrates `v3-ai` at `4ac10307c1`. Account deletion expires the participant cookie in the active namespace and invalidates the affected groups. The [verification record](./2026-09-19-dpo-first-release-completion-plan.md#active-execution-checkpoint) separates the current checks from the earlier classroom trials.

**31 December follow-up.** [Private points `af9d63e40f`](https://github.com/uzh-bf/klicker-uzh/commit/af9d63e40fa40e731dc0ecd906e9fd68b774c0b7) credits passing group members before their first leaderboard join. Invalid microlearning answers roll back the entire attempt. A busy submission keeps the answers on screen for manual retry. The English and German notices explain private scores and when other participants can see a username.

[The grading correction `c7f2f2dfd8`](https://github.com/uzh-bf/klicker-uzh/commit/c7f2f2dfd85b2acd9e8637fee08ef54e127332d8) preserves the order of locks during membership changes. On staging, verify that the last member can leave during grading and the lecturer can retry without duplicating awards.

**After this release**

1. Identify external KB import writers and test missing provenance. Define when changed audiences require fresh confirmation for existing materials. Keep published bylines outside the exception until the DPO clarifies attribution.
2. Review #6253’s attested downloads and the distinction between a release receipt and client delivery. Keep assessment independent of optional choices. Recheck research eligibility at release and settle transcript media scope before including that class.
3. The combined #6258 and #6267 test verified withdrawal and excluded legacy summaries after a first refusal and later opt-in. Resolve correctness for attempts spanning a choice change and prove retirement of empty scopes before activating optional LA. Require group-only lecturer reporting. Keep operational response collection independent.
4. Review #6257 and the documented responses to bot feedback before merging. On an authorized staging candidate, repeat classroom checks with concurrent courses and verify private accrual, rank eligibility and deletion. Keep LA activation separate.
