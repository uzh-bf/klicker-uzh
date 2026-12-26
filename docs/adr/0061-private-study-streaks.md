# 61. Private weekly study streaks, derived at read time

- **Status:** Accepted — 2026-08-23, revised 2026-12-22

## Context

Students asked for lightweight progress feedback that is visible only to them.
Course leaderboards compare students with each other and are an explicit opt-in.
A study streak instead rewards coming back to practice quizzes and
microlearnings over the semester.

A daily streak does not fit how students study. Many of them practise on fixed
days around their lectures, so a daily goal ends their streak every week
although they practise regularly. It also punishes semester breaks.

## Decision

**A streak counts weeks.** A practice day is a Europe/Zurich calendar date on
which the student answered at least five different questions in practice quizzes
or microlearnings of the course. Correctness does not matter, flashcards count,
and content elements do not. A week from Monday to Sunday counts once it holds
two practice days, weekends included.

**Missing a week is forgivable.** Each streak can skip two weeks. The third
missed week ends it, and the next streak starts with two skips again. The
running week, weeks that the course covers only partly, and lecture-free weeks
(the week after Easter Sunday and the weeks of Christmas and New Year) are never
missed. Practice in such a week still counts.

**Every course participant has a streak.** It applies to gamified,
non-assessment courses and does not depend on `Participation.isActive`, which
only controls leaderboard participation. The goal is shown while the course runs
and has at least five published practice quiz questions. Microlearnings alone
cannot carry it, because each of them can be answered only once.

**Nothing is stored.** `packages/graphql/src/services/studyStreak.ts` derives
the streak from the existing `QuestionResponseDetail` rows on each read. The
only schema change is an index on `(participationId, createdAt)`.

**The streak is private.** `Participation.studyStreak` resolves to null for
everyone except the participant who owns the row, also when a lecturer or
another participant reaches the participation through a leaderboard entry.

**The streak fails open.** A failed read is logged and hides the streak, but
never the page around it. The backend environment variable
`STUDY_STREAKS_ENABLED=false` hides streaks everywhere without a rollback.

## Considered alternatives

- **Streak state on `Participation`.** Stored counters need a write after every
  answer batch, a rollout migration, repair logic, and join and leave rules.
  Reading the answers of one student is cheap, and a change of the rules applies
  to the whole semester at once.
- **A separate opt-in or a tie to the leaderboard.** The streak is private and
  uses data that exists anyway, so an additional choice protects nobody. Tying
  it to the leaderboard would hide it from students who avoid comparison.

## Consequences

- A change of the rules also changes past weeks. Existing streaks can grow or
  shrink with such a release.
- Practice from before the rollout counts in running courses.
- Extending the streak to other activities requires that they write
  `QuestionResponseDetail` rows. Regular live quizzes do not.
- Removing the feature takes no data migration beyond dropping the index
  `QuestionResponseDetail_participationId_createdAt_idx`.
