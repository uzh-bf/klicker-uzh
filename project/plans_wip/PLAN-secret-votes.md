# Secret votes in assessment live quizzes

## Approval summary

**Why and what changes?** Faculty elections still run on KlickerUZH v2, which
is being retired. v3 gets a secret-vote mode for assessment live quizzes: only
eligible participants vote, each exactly once, and nothing stored relates a
participant to a choice. The design is decided in
[ADR 0058](../../docs/adr/0058-secret-votes-separate-voter-mark-from-ballot.md).
It is delivered as three stacked PRs on `v3-audit-merge`: the data model and
block lifecycle, the voting path through the assessment response API and
worker, and finalisation with the result view.

**What stays unchanged?** The PWA. Ordinary assessment quizzes, their
submission evidence, and non-assessment live quizzes. Every ballot still goes
through Hatchet.

**What could change the decision?** The design leaves forensic residuals
(arrival order, Hatchet event times) that the owner accepted on the condition
of short retention; retention must be checked before the first real vote.
Voters and ballots are not equal by construction; a deviation is shown, not
prevented. No open decisions remain for this batch.

**How will we know it is done?** The acceptance evidence below passes on the
top of the stack, and the three PRs are open as drafts with green CI.

**What does approval authorize?** Granted by the owner on 2026-12-04: branching
from `v3-audit-merge`, the ADR, implementation, local commits, pushes to the
task branches, and draft PRs. Withheld: marking ready, merging, deployment,
and any change to the staging or production configuration.

## Execution details

### Binding contracts

- ADR 0058 is the contract for routing, eligibility, the voter mark, the
  ballot, counting, finalisation, counts, and the audit boundary.
- First version: SC elements only, no points, no correctness, no block timers,
  `isSecretVote` only on assessment-enabled live quizzes, settable only while
  the quiz is not yet published. The flag is set by a reviewed script; a
  Manage toggle is a follow-up.
- Fail closed: routing uses the signed `secret` claim of the correlation key;
  a missing Redis state rejects; the assessment processor discards secret
  commands before any write.
- No secret-ballot code path writes the participant ID, a hash of it, the
  `submissionId`, or a receive timestamp next to a choice: not in Hatchet
  payloads or metadata, logs, audit events, Redis, PostgreSQL, or the browser
  response.
- An executed block of a secret quiz cannot be activated again.
- Reset, cancel, and deletion discard the secret tables with the quiz
  (owner ruling 2026-12-01: reset stays possible).
- The PWA contract holds: every 2xx echoes the `submissionId` and a constant
  `hatchetEventId` string; rejections use 401 and 503, which the PWA already
  shows.

### Topology and sequence

Stack on `v3-audit-merge`, one writer (main session). Each layer is safe on
its own:

1. **Data model, lifecycle, and fail-closed guards** (`packages/prisma`,
   `packages/graphql/src/services/liveQuizzes.ts`, `packages/util/src/blocks.ts`,
   the assessment processor guard, the flag script). One migration:
   `LiveQuiz.isSecretVote`, `SecretBallot` (keyed on `submissionId`, no
   timestamps), `SecretVoteParticipation` (no timestamps), and
   `SecretVoteRound` with the counts. Activation validates the constraints,
   writes the eligible set before publishing, adds the `secret` claim, and
   rejects reactivation. Close and delayed aggregation skip secret instances;
   evaluation, cockpit, and control show no results for an open secret block;
   reset, cancel, and deletion clean the new tables. The response API rejects
   secret-claim submissions until layer 2 lands.
2. **Voting protocol** (`apps/response-api`, `apps/hatchet-worker-response-processor`,
   finalisation handler in `packages/graphql` and `packages/hatchet`). Voter
   mark scripts, the `response-received:secret-ballot` event and worker task,
   the closed mark at close, and finalisation with the drain wait.
3. **Result view** (`apps/frontend-manage`). Counts next to the results of a
   finalised secret block, with screenshots.

### Test portfolio

| Risk | Obligation | Seam |
| --- | --- | --- |
| A secret submission reaches the identity-bound path | add new | response-api server test; assessment processor guard test |
| A participant is counted twice (concurrent submit, retry, crash between steps) | add new | response-api server test against a real Redis |
| An ineligible participant or a closed block is accepted | add new | same response-api test |
| Identity or `submissionId` in the Hatchet payload, metadata, logs, or browser response | add new | response-api test on pushed payload, metadata, log fields, and response body |
| A Hatchet retry or PWA resend counts a ballot twice; a late ballot survives finalisation | add new | worker and finalisation integration test with PostgreSQL |
| Finalisation miscounts or keeps ballots; close, delayed aggregation, reset, or cancel overwrite or leave secret data | add new | graphql service tests |
| Reactivation, timers, or non-SC elements slip through | extend existing | live-quiz activation tests |
| Nothing in the database relates a participant to a choice after a full round | add new | finalisation integration test scanning the secret tables and `LiveQuizResponse` |

### Verification

Type check, Biome, and the targeted Vitest suites per layer, with local
PostgreSQL and Redis. CI on each draft PR. One end-to-end run through the
PWA (host Playwright or agent-browser) on the stack top when a full local
stack is available; otherwise recorded as a gap for the staging rehearsal. One independent final review of the
integrated stack (security, data integrity, architecture).

### Pause triggers

A required change to the PWA, to ordinary assessment processing, or to the
audit contract beyond excluding secret quizzes; a second migration; a CI
failure caused by the audit line itself rather than this stack.

## Progress

- 2026-12-04: ADR agreed with the owner. Independent critique done; its findings
  are folded into ADR 0058 and this plan (fail-closed routing, lease instead
  of a pending set, close cut, PWA response contract, re-cut stack). Next:
  layer 1.
- 2026-12-04: Layers 1 to 3 implemented on one branch, one commit per layer
  (the session may push only one branch, so the stack is one draft PR with
  layered commits). Type checks pass for util, graphql, response-api, the
  response worker, hatchet and frontend-manage. Targeted suites pass with
  local PostgreSQL and Redis: graphql live-quiz lifecycle (22, of which 9
  secret-vote), response-api (33, of which 12 against a real assessment Redis),
  response worker (36, including the processor guard and 6 ballot tests).
  Additions beyond the first draft: activation refuses to rebuild a round that
  already saw a voter, acceptance or close (concurrent activation); the
  finalisation starts 35 seconds after the close so in-flight submissions finish
  or lose their lock first. The Manage result view was checked in a browser
  against a synthetic API (counts, mismatch warning, German text); not yet
  against the full stack.
- 2026-12-04: Integrated final review found four issues, all confirmed and
  fixed: a ballot whose push outlasts the finalisation is now counted as
  `late` on the round instead of vanishing (and its late voter mark no longer
  re-creates Redis keys; a resent confirm counts once); finalisation
  scheduling is retried, alerts on lasting failure, and has a recovery script;
  a finalisation retry still removes leftover Redis state; the ballot worker
  discards ballots of another block execution. Suites: graphql lifecycle 23,
  response-api 36, ballot worker 7.
- 2026-12-09: After the 9.12. v2 lock-outs the owner approved a self-service
  pre-check: the session link of an assessment live quiz answers before the
  quiz runs with "on the list" (quiz name) or "not on the list" (the verified
  addresses that were compared). Query `liveQuizEligibility`, PWA card with
  30-second polling that reloads once the quiz runs. Graphql eligibility tests
  (8) pass; PWA type check passes; card checked in a browser against a
  synthetic API (both states, English and German, desktop and phone width).
- Open before a real vote: audit lifecycle event for the finalisation counts
  (would extend the audit contract, a pause trigger); a Manage toggle instead of
  the flag script; Hatchet, ingress and Redis-persistence retention around a
  vote; end-to-end rehearsal through the PWA on staging.

