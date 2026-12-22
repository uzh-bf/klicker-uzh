---
type: Decision Record
title: 'FSRS-7 orders spaced-repetition practice instead of SM-2'
description: Practice is ordered by the recall that FSRS-7 predicts, and SM-2 is no longer computed.
---

# FSRS-7 orders spaced-repetition practice instead of SM-2

## Key points

- Practice shows unanswered stacks first, then the ones the student will most likely have forgotten.
- FSRS-7 with the published default weights replaces SM-2. The SM-2 fields stay in the schema but are not updated.
- Below half correct counts as "Again", partly correct as "Hard", fully correct as "Good". "Easy" is never used.
- **No answers may be accepted during the release until the one-time backfill has run**, because there is no fallback for older answers.

## Context and decision

Spaced-repetition practice quizzes and the course practice pool ordered stacks
by an SM-2 due date. SM-2 ignores how much time passed since the last answer,
resets every failed element to a one-day interval and cannot express partial
answers except as a pass/fail threshold. An offline replay of all
spaced-repetition practice answers since 2022 showed that FSRS-7 ranks each
student's elements by recall clearly better than SM-2 (per-student AUC 0.72
against 0.63). Fitting its weights to Klicker answers did not improve this
ranking considerably, so the published default weights are used.

Each `QuestionResponse` now also stores the FSRS-7 memory state (slow and fast
stability, difficulty). Answers are mapped to ratings from the graded
correctness: below 0.5 is Again, from 0.5 up to below 1 is Hard, and fully
correct is Good; flashcards use their self-rating the same way, and selection
answers first remove the chance of picking a correct entry by guessing, as
`(c - p) / (1 - p)` for correctness `c` and `p = solutions / entries`. Easy is
not used, because automatic grading cannot tell an effortless answer from a
correct one. Content elements and questions without a sample solution are
always graded as correct, so they get no FSRS state.

The order shows unanswered stacks first, then answered stacks by the lowest
predicted recall at load time among their graded elements, then stacks that
only contain elements without recall information, least recently viewed first.
Ordering by current recall rather than by a due date matches what the
evaluation measured and needs no stored date; `nextDueAt` is still written for
graded elements as the time when recall falls to 90 %.

SM-2 is no longer computed. Its fields stay in the schema, unchanged, until a
later cleanup removes them; going back to SM-2 would mean replaying it from the
stored answers. A graded element without FSRS state has not been answered yet,
so there is no SM-2 fallback. To make that hold for earlier answers, KlickerUZH
accepts no answers during the release until a one-time backfill
(`packages/graphql/src/scripts/2026-12-02_backfill_fsrs_state.ts`) has
regraded and replayed every response's stored answers. Choice answers stored
before July 2025 hold only the selected indices and are converted to the
current format before regrading. If some answer attempts were not stored, the
stored answers are replayed and the gap is reported.
