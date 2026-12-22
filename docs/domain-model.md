---
type: Domain Model
title: Domain Model
description: Core entities (User vs Participant, Course, Element, activities), status lifecycles, course copy and deletion, and gamification.
timestamp: '2026-12-22'
tags:
  - backend
  - prisma
---

# Domain Model

**Points and XP follow different rules.** Points need an _active_ `Participation` in the course and go to `LeaderboardEntry.score`. XP is always awarded and goes to `Participant.xp`, also for students who left the leaderboard. Both are computed in `packages/graphql/src/services/stacks.ts:computeAwardedPointsAndXP`. Repeated answers earn points only after the instance's `options.resetTimeDays`, and XP only after `XP_AWARD_TIMEFRAME_DAYS`.

The schema is in [packages/prisma/src/prisma/schema/](../packages/prisma/src/prisma/schema/), split by area.

## Key points

- `User` is a lecturer and `Participant` is a student. A student joins a course through `Participation`.
- `Participation.isActive` controls the leaderboard only. Never use it for access.
- A placed question (`ElementInstance`) is a snapshot. Later edits to the `Element` do not reach it.
- Deleting a course keeps its live quizzes. Duplicating a course shares its Elements and copies no student data.
- Practice order comes from FSRS-7. The SM-2 fields are no longer computed.

## Lecturers and participants

`User` and `Participant` are unrelated models. Never mix them.

|           | `User` (`user.prisma`) | `Participant` (`participant.prisma`)      |
| --------- | ---------------------- | ----------------------------------------- |
| Who       | Lecturers and admins   | Students                                  |
| App       | Manage, Control        | PWA, Chat                                 |
| Login     | Edu-ID, delegated      | Password, SSO, magic link, LTI, temporary |
| Role enum | `USER`, `ADMIN`        | `PARTICIPANT`, `TEMPORARY_PARTICIPANT`    |

A participant joins a course through **`Participation`**, unique per course and participant. The domain word is _participation_, not "enrollment".

**`Participation.isActive` is the choice to appear on the course leaderboard, and nothing else.** It defaults to `false`. Leaving the leaderboard sets it back to `false` and keeps the row and the points. Access is decided differently:

| Access to                                  | Decided by                                                      |
| ------------------------------------------ | --------------------------------------------------------------- |
| Course chatbots and student practice tools | The `Participation` row exists, whatever `isActive` says        |
| Assessment courses and their reports       | An accepted course invitation and an active participant account |

### Participant data-use choices

`researchConsent` and `learningAnalyticsConsent` on `Participant` are global choices, not per course, and default to `false`. `ParticipantDataUseEvent` is the append-only audit trail; a database trigger blocks changes to it.

- `true` includes **all** stored data of the participant in future exports or analytics, `false` excludes all of it.
- Analytics results count only when the course was recomputed after the current choice.
- A withdrawal request is created only when the choice changes from `true` to `false`. Accounts from before the consent release have no such request, so processing the queue does not clean up their old analytics data.
- `Course.areAnalyticsValid` says whether computed data is current. It is not a course-level opt-in ([ADR 0023](./adr/0023-global-learning-analytics-choice-and-course-gate.md)).
- Answers, points and assessment records are operational data, not analytics.

Chatbot and live-quiz analytics rows join the course through their owning object and do not store their own `courseId`.

### Assessment participant invitations

`ParticipantInvitation` admits one email address to one SSO course, possibly before a `Participation` exists. It is `PENDING` until it is linked to a `Participant`, and then stays as the immutable admission record. Only pending invitations can be deleted.

An invitation is accepted immediately only when exactly one active participant matches through a verified **affiliation** account. The email domain proves nothing. An import takes at most 200 rows and reports invalid rows individually.

## Content hierarchy

- **`Element`** is an item in a lecturer's question bank. It has a type, a version, and typed JSON options.
- **`ElementInstance`** is an Element placed in an activity. **It is a snapshot**: `elementData` and `options` are copied, and editing the Element later does not change published instances. `results` accumulate on the instance.
- **`ElementStack`** groups instances in practice quizzes, microlearnings and group activities. **`ElementBlock`** groups them in live quizzes and has its own schedule status.

`ElementType` is one of `SC`, `MC`, `KPRIM`, `FREE_TEXT`, `NUMERICAL`, `CONTENT`, `FLASHCARD`, `SELECTION` or `CASE_STUDY`. `packages/graphql/src/services/stacks.ts` handles the differences between types. The scoring math is in `packages/grading/src/index.ts`: MC gives partial credit by the number of wrong choices, and KPRIM gives half the points for one wrong choice and none for more.

## Chatbot response examples

A chatbot has at most one `ResponseExampleSet`. Its `ResponseExample` rows belong to one exact `chatMode` and have the status `CANDIDATE`, `APPROVED`, `NEEDS_REVIEW` or `REJECTED`. `ResponseExampleEvidenceReference` stores source, chunk, content hash and citation anchor, but never the source text.

Reviews change the current row; there is no revision history. [Chat platform](./chat-platform.md#owner-governed-response-examples) describes how chat uses the examples.

## Course chatbots

A `Chatbot` belongs to one `User` and one `Course`. Its status is `DRAFT`, `PENDING_APPROVAL`, `REJECTED`, `PUBLISHED` or `PAUSED`. Participants reach only a published chatbot, and only with a `Participation` in its course.

Edits to a published chatbot collect in `draftConfig` and go live when an administrator approves that exact `revisionVersion` ([ADR 0043](./adr/0043-review-chatbot-revisions-before-activation.md)). `saveChatbotRevision` is the only write path. Approval of a chatbot is separate from the account's AI access. Modes, models and credits are described in [Chat platform](./chat-platform.md) and [Chat models and credits](./chat-models-and-credits.md).

## Activities

`quiz.prisma` defines four activities: `LiveQuiz` (called "session" in older code), `PracticeQuiz`, `MicroLearning` and `GroupActivity`. The database view `UserActivities` lists all four together.

Status enums:

| Enum                 | Values                                               | Applies to           |
| -------------------- | ---------------------------------------------------- | -------------------- |
| `PublicationStatus`  | DRAFT, SCHEDULED, PUBLISHED, ENDED, GRADED, TEMPLATE | all four activities  |
| `ElementStatus`      | DRAFT, REVIEW, READY                                 | Element              |
| `ReviewStatus`       | INCOMPLETE, REVIEWED, MODIFIED_AFTER_REVIEW          | activity review flow |
| `ElementBlockStatus` | SCHEDULED, ACTIVE, EXECUTED                          | LiveQuiz blocks      |
| `AccessMode`         | PUBLIC, RESTRICTED                                   | LiveQuiz             |

**`ElementStatus` is only a note for people.** Lecturers set it by hand, new Elements start as `READY`, and it never changes on its own. It does not block use in an activity and does not mean that somebody approved the Element. Anyone with read access may change it, on purpose.

The general worker publishes and ends scheduled activities. Without it, a `SCHEDULED` activity never goes live ([Async and workers](./async-and-workers.md)).

## Knowledge bases

`KB` and `KBResource` hold lecturer-owned course material. Document search and the knowledge graph are derived from them. See [Knowledge bases](./knowledge-bases.md).

## Course deletion

**Deleting a course does not normally delete its live quizzes.** Practice quizzes, microlearnings and group activities cascade with the course. Live quizzes are only disconnected and reappear as unassigned activities. With `deleteDraftActivities`, linked draft live quizzes are deleted too.

A published live quiz blocks the request. Deletion runs in the background; see [Async & Workers](./async-and-workers.md#course-duplication-and-deletion).

## Course duplication

**A copy shares its Elements with the source. Only the instances are new.** `duplicateCourse` copies everything in one transaction, so there is a full copy or none.

- **Permissions fail closed.** The user needs ADMIN on the course, on every selected activity, and derived ADMIN or OWNER on every Element behind them. One missing permission aborts the copy with `COURSE_DUPLICATION_PARTIAL_FAILURE`.
- **Copied:** the selected activities, course settings, and direct permissions. The person who duplicates becomes OWNER. Other source owners get ADMIN on the copy.
- **Not copied:** participants, groups, responses, results and leaderboards. Activities start as DRAFT, and live-quiz PINs are new.
- **Snapshots stay:** a copied instance keeps the source instance's `elementData`, even if the Element has changed since. `areInstancesOutdated` shows the difference.
- **Dates** shift by calendar days between the old and new course start and keep the Zurich wall-clock time across DST changes.

## Gamification details

- `LeaderboardEntry` has the type `SESSION` or `COURSE`. Responses keep their totals in `QuestionResponse` and `QuestionResponseDetail`.
- Live-quiz points are correctness points plus a time bonus, plus optional base points (`packages/grading/src/index.ts:computeAwardedPoints`). The bonus shrinks with the time since the first **fully correct** response to that question, not since the block opened.
- Achievements are awarded at two places: to the top three when a live quiz ends (`liveQuizzes.ts`, only with sample solutions and at least three scored participants), and when a group activity is graded (`groups.ts`).

## Spaced repetition

Practice orders stacks by predicted recall with FSRS-7: unanswered stacks first, then the lowest recall ([ADR 0059](./adr/0059-fsrs-7-orders-spaced-repetition-practice.md)). The older SM-2 fields remain in the schema but are no longer computed. Do not use them.
