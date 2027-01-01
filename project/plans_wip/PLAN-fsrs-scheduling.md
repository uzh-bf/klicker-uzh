# FSRS-7 scheduling for spaced-repetition practice

## Goal

Replace SM-2 with FSRS-7 for ordering spaced-repetition practice quizzes and
the course practice pool, as decided in
[ADR 0059](../../docs/adr/0059-fsrs-7-orders-spaced-repetition-practice.md).

## Non-goals

- No change to grading, points, XP or leaderboards.
- No change to sequential practice quizzes or microlearnings.
- No removal of the SM-2 database fields yet (later cleanup PR); the SM-2 computation and every SM-2 read are removed.
- No fitting of FSRS weights in the app; the default FSRS-7 weights are used.
- No repetition of missed elements within a session: the order is fixed when
  the practice quiz or pool loads, and a missed stack moves forward only after
  a reload.

## Design answers

- **Domain vocabulary:** the scheduled unit is a `QuestionResponse`, one per
  `Participant` x `ElementInstance`; ordering applies to `ElementStack`s of a
  `PracticeQuiz` with `orderType = SPACED_REPETITION` and the course practice
  pool.
- **Layer footprint:** `packages/prisma` (three nullable `QuestionResponse`
  fields, migration, analytics sync), `packages/graphql` (`lib/fsrs.ts` for
  the algorithm, `lib/spacedRepetition.ts` for rating mapping, state updates
  and ordering, `services/stacks.ts` write paths, `scripts/fsrsBackfill/replay.ts`
  and its script for the backfill, `ts-fsrs` dependency), `docs/adr`. No
  GraphQL schema, frontend or i18n change.
- **Auth:** unchanged; existing participant answer and quiz endpoints.
- **Gamification/async:** none.
- **Rating mapping and ordering:** as decided in ADR 0059.
- **Test evidence:** unit tests for `lib/fsrs.ts`,
  `lib/spacedRepetition.ts` and `scripts/fsrsBackfill/replay.ts`, graphql
  typecheck, the backfill on the seeded dev database and on a local copy of
  exported production data, browser check of a spaced-repetition practice quiz
  in the dev stack.

## Slices

1. Schema fields, FSRS module, write paths, ordering without SM-2, tests,
   ADR.
2. One-time backfill that regrades and replays the stored answers of every
   response through FSRS-7, with a dry run, receipts and rollback. Slices 1 and
   2 share one PR.
3. Later: remove the SM-2 database fields, and the backfill script with its
   type check (`check:fsrs-backfill`) once it has run in production.

## Progress

- **2026-11-19:** Slice 1 implemented; migration, dependency install and test
  run pending in the dev container.
- **2026-11-23:** Migration created and dependency installed; graphql typecheck
  and unit tests pass in the dev container. Slice 1 committed in four commits
  (schema, FSRS module, integration, docs). Browser check of a
  spaced-repetition practice quiz still pending.
- **2026-12-02:** Evaluation repeated on all practice answers since 2022
  (about 486,000 repeats); FSRS-7 with default weights confirmed. Slice 2
  implemented: `planFsrsBackfill` regrades stored answers with the production
  grading (converting choice answers stored before July 2025) and replays
  them.
- **2026-12-04:** After review: SM-2 is no longer computed and the ordering
  has no SM-2 fallback; a graded element without FSRS state counts as
  unanswered. The release takes KlickerUZH offline until
  the backfill has run. The backfill now replays incomplete histories and
  reports the gaps, binds the write run to a recent dry run of the same
  database, writes the receipt before each commit, writes in chunks of 500 and
  can roll back a run.
- **2026-12-05:** Backfill tested on a local copy of exported production data:
  dry run, write run, a second write run with 0 updates, rollback and
  re-applying all succeeded, and no graded response is left without FSRS state.
  Script reviewed.
