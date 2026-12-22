---
type: Decision Record
title: Secret votes separate the voter mark from an identity-free ballot
description: Secret-vote live quizzes record who voted and what was voted in two unrelated places, with no stored value or key that relates them.
timestamp: '2026-12-04'
tags:
  - assessment
  - privacy
  - response-processing
---

# 58. Secret votes separate the voter mark from an identity-free ballot

Status: Accepted (2026-12-04)

## Context

Faculty elections ran on KlickerUZH v2 in `SECRET` storage mode: v2 kept
per-option counts and the set of participants who voted, never the pairing.
v2 is being retired, so v3 needs the same capability. The vote of 2026-12-09
still runs on v2; this decision has no deadline attached.

Requirements set by the product owner:

- Nothing stored may identify who voted for what, including against operators
  with database access.
- Only invited participants of the assessment course may vote, exactly once.
  No vote is counted twice and no ineligible vote is counted.
- A vote that is not counted must be visible, not silently lost.
- Storing who voted (without the choice) is allowed, as in v2.
- Every ballot goes through Hatchet. No new participant flow in the PWA.
  Existing element types and the live-quiz activity are reused; a new round is
  a new quiz.
- No cryptographic voting protocol (blind signatures, mix-nets).

The assessment pipeline on the audit line does the opposite by design. The
response API puts `participantId` and the answer into the
`response-received:assessment` command, and the processor persists a
`LiveQuizResponse` plus submission evidence bound to the participant
(`docs/assessment-audit-evidence.md`). That pipeline cannot carry a secret
ballot. Its mechanics are still the right base: acknowledgement only after
Hatchet returns an event ID, `503` on a failed push, a bounded PWA retry,
block-execution binding, rejection after block close, and idempotent
aggregation.

In assessment mode the response API holds no state today: it has `APP_SECRET`
and Hatchet, and does not use Redis. The owner approved a Redis connection for
the assessment deployment only.

## Decision

A live quiz in an assessment course can be marked `isSecretVote`. The flag is
immutable once the first block was activated. Secret quizzes allow only SC
elements in the first version, carry no points or correctness, and have no
block timers.

Every copy of a secret quiz (duplicated quiz, duplicated course, template, or
quiz created from a template) is a secret quiz too: a copy that lost the flag
would store its answers with the voter's identity. It also keeps the label of a
restricted vote (see voter groups). A copy placed where a secret vote cannot
run, or in a course where nobody carries the label, is refused when its first
block is opened.

Voters see on the voting page, and organisers in the wizard and the cockpit,
that the quiz is a secret vote and what is stored. The voter's own browser
keeps the submitted choice to display it, as for every live quiz.

No value that relates a participant to a ballot is ever stored, and no key
exists from which such a relation could be recomputed. Eligibility and
exactly-once are enforced on the participant; the ballot travels separately
and carries no identity.

**Routing.** The backend marks every correlation key it issues for a secret
quiz with a signed `secret` claim. The response API routes on that claim, never
on Redis state: a secret submission can never reach the identity-bound
`response-received:assessment` path, and missing Redis state rejects the
submission. As a second guard, the assessment processor discards any command
for a secret quiz before it records evidence or a response.

**Eligibility.** Block activation writes the set of participants who may take
part (the existing assessment access predicate: a course `Participation`) into
the assessment Redis for each instance, before the block is published to
participants. A failed write fails the activation. The roster is frozen for
the duration of the block.

**Voter groups.** Votes of a body that are restricted to a subgroup (only
professors, one committee) use the same course list. A list entry
(`ParticipantInvitation`) can carry labels, uploaded in an optional `labels`
column of the list CSV, and a secret quiz can name one label
(`LiveQuiz.secretVoteLabel`, set together with the flag). Its electorate is
then the course participations whose accepted list entry carries that label;
without a label it is the whole course. Activation rejects a label that no
signed-in participant carries. Labels narrow only the roster that is frozen
into Redis; voter mark, ballot and counting are unchanged, and a relabelled
entry affects rounds opened afterwards. A re-upload replaces the labels of an
existing entry, also of an accepted one. Course participants outside the label
get the pre-check answer instead of the questions, also while the quiz runs, and
the response API rejects their ballot.

**Pre-check.** Because the roster is frozen when a round opens, voters check
their eligibility beforehand: the session link of an assessment live quiz
answers before the quiz runs (`liveQuizEligibility`). After Edu-ID sign-in it
tells the signed-in participant, and only them, whether they hold the course
participation, naming the quiz only when they do. An ineligible participant
sees the verified affiliation addresses that were compared with the list, so
the organiser can add the right one. A participant on the list who lacks the
label of a restricted vote is told that the vote is for another group, without
the label being named. It never reveals the list, its size, or
anything about other participants, and touches no ballot or voter mark.

**Voter mark.** The assessment response API authenticates the participant
exactly as for assessments and validates the choice against the instance. It
uses the assessment Redis (assessment deployment only). Per instance and block
execution it keeps an order-independent set of participant IDs that voted
(a sorted set with equal scores, so storage order is lexical, not arrival
order), and a short-lived in-flight lock per participant:

1. Block marked closed, or not eligible: answer `401`, push nothing.
2. Already voted: answer `208`, push nothing.
3. In-flight lock held (a request of the same participant is still running):
   answer `503`, push nothing; the PWA retries once.
4. Otherwise take the lock (30-second expiry) and push the ballot command.
5. After Hatchet returned an event ID: add the participant to the voted set,
   increment the identity-free `accepted` counter, release the lock, answer
   `200`.
6. Failed push: release the lock and answer `503`, so the PWA retry (same
   `submissionId`) and a later manual retry are possible.

Steps 1 to 4 are one atomic Redis script, as is step 5. A crash between the
steps leaves no permanent state: the lock expires and the participant can
submit again. Answers to the browser carry no Hatchet event ID.

**Ballot.** The `response-received:secret-ballot` command contains only the
quiz, instance, block execution, the validated choice, and the `submissionId`
that the PWA already generates randomly per submit action and reuses for its
retries. It carries no participant ID, no receive timestamps, and no request
logging context. Request logs, Hatchet metadata, and worker logs for secret
ballots contain neither the participant nor the `submissionId`, because the
`submissionId` is a receipt the participant holds.

**Counting.** A dedicated task on the assessment response worker inserts one
`SecretBallot` row per command, keyed on `submissionId` (no serial ID, no
timestamps).
A Hatchet retry and a PWA resend of the same submit action are therefore
counted once. No `LiveQuizResponse`, no submission audit evidence, no Redis
votes hash, and no live result aggregation are written for secret ballots.

**Finalisation.** Closing a block first marks the instances closed in Redis,
so no further ballot is accepted, then closes the block in PostgreSQL and
starts a finalisation task. The task waits until the counted ballots reach
the accepted count, at most 5 minutes after close. Then, under a lock that
ballot inserts for the same instance also take, it writes one
`SecretVoteParticipation` row per voter, aggregates the ballots into
`ElementInstance.results`, stores the counts, and deletes the `SecretBallot`
rows of that block execution. A ballot that arrives after finalisation is
discarded without its choice and increments the round's `late` count, so it
stays visible however long its push took; its voter mark is not written
either. Afterwards the Redis state is deleted, also by a retry of a
finalisation that already committed. Scheduling the task is retried; when it
keeps failing, the operators are alerted and finalise the round with
`packages/graphql/src/scripts/finaliseSecretVotes.ts`. Results are not readable through any evaluation path (cockpit,
control app, evaluation link) before finalisation has committed, and the
standard close aggregation never runs for secret instances.

**Counts instead of voiding.** The result view shows `voters`, `accepted`,
and `counted`, and `late` when it is not zero. The system never voids a round; whether a difference
requires a repeat is the chair's decision. `counted < voters` means a ballot
was lost after acceptance. `counted > voters` means a ballot was counted for a
push that the response API saw as failed and the participant then submitted
again with a new `submissionId`.

**Audit boundary.** Secret quizzes are excluded from submission-evidence
coverage. Lifecycle evidence (activation, block open and close, finalisation
with the counts) stays in the audit trail, because it contains no ballot.

## Alternatives considered

- **Per-block HMAC token** (`HMAC(blockKey, participant)` as ballot identity,
  key deleted at finalisation). Gives voters equal to ballots by construction,
  but while a block is open anyone holding the key and database access can
  relate participants to ballots. Rejected by the owner for that window.
- **Key only in response-API memory.** Nothing stored, but a second replica or
  a restart during a vote lets participants vote twice.
- **Key in a vault or derived from `APP_SECRET`.** Moves the window to whoever
  can read that secret; a derived key makes it permanent.
- **Blind signatures.** The only option that also holds against an operator
  observing the running service. Needs cryptography and a two-step flow in the
  PWA; out of scope for this version.
- **Synchronous PostgreSQL write without Hatchet.** Rejected: every ballot
  goes through Hatchet.

## Consequences

- The PWA submits as before and only adds the notice. Manage needs the flag and
  the result view; the flag can be set by a reviewed script first.
- The assessment response API becomes stateful towards the assessment Redis
  (read and write). The non-assessment deployment is unchanged.
- Voters and ballots are not equal by construction. Exactly-once per
  participant holds as long as no push fails ambiguously; a deviation is
  visible in the counts, not prevented.
- The server sees participant and choice in the same request. An operator who
  observes the running service can relate them; only blind signatures would
  prevent that.
- Arrival order is a forensic-level relation: the Redis write log and the
  Hatchet event order (or ingress logs and Hatchet event times) can be joined.
  The owner accepted this residual (2026-12-04) on the condition of short
  Hatchet, ingress, and Redis-persistence retention around a vote. This has to
  be verified before the first real vote.
- A crash after a successful push but before the voter mark lets the
  participant submit again; both ballots count and `counted > voters` shows
  it.
- Resetting, cancelling, or deleting a secret quiz discards its ballots,
  participation records, and counts like any other assessment quiz. An executed block of a secret quiz
  cannot be activated again, so a closed round cannot be reopened.
- Removing a participant later must delete only eligibility. Participation
  rows and finalised results stay unchanged.
- Small electorates leak by arithmetic (a unanimous result reveals every
  vote). The software does not prevent this. Label-restricted votes make small
  electorates more likely.
- A label change alters who may vote in later rounds without adding or
  removing a course participation, so it emits no participant-eligibility
  audit event.

## Open points

- Where secret voting is first rehearsed, given staging runs the audit line
  with `rollout: all`.
