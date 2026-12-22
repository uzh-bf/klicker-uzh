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

**The fact most likely to be guessed wrong: gamification runs on two separate tracks.** Points require an _active_ `Participation` in the course and land in `LeaderboardEntry.score`; XP accrues **unconditionally** and lands on `Participant.xp`. Both are computed in `packages/graphql/src/services/stacks.ts:computeAwardedPointsAndXP` — points throttled per instance via `options.resetTimeDays`, XP throttled by the `XP_AWARD_TIMEFRAME_DAYS` constant. A participant who left the leaderboard still earns XP.

Schema sources live in [packages/prisma/src/prisma/schema/](../packages/prisma/src/prisma/schema/) (split by area — see [Data & Migrations](./data-and-migrations.md)).

## Two user populations

|           | `User` (`user.prisma`)    | `Participant` (`participant.prisma`)               |
| --------- | ------------------------- | -------------------------------------------------- |
| Who       | Lecturers/admins          | Students                                           |
| App       | frontend-manage / control | frontend-pwa / chat                                |
| Login     | Edu-ID OIDC, delegated    | username/password, SSO, magic link, LTI, temporary |
| Role enum | `USER` / `ADMIN`          | `PARTICIPANT` / `TEMPORARY_PARTICIPANT`            |

They are unrelated models — never conflate them. A `Participant` joins a `Course` through **`Participation`** (`@@unique([courseId, participantId])`, carries `isActive`) — the domain word is _Participation_, not "Enrollment". Course names like "Testkurs" are seed data only (`packages/prisma-data/src/data/seedTEST.ts`).

`Participation.isActive` is the **course-leaderboard opt-in**, not an enrollment flag. It defaults to `false`; joining the course leaderboard flips it to `true`, and leaving the leaderboard sets it back to `false` while keeping the row and collected points. The existence of the `Participation` row is the course-membership check used by participant chatbot discovery, participant chatbot access regardless of `isActive` (`apps/chat/src/lib/server/apiGuards.ts:requireParticipation`), and student MCP practice access. Assessment course access and assessment report issuance are backed by the **accepted course invitation** plus an active participant account — never by `Participation.isActive` — so leaderboard-inactive students keep their assessment and practice access.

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

- **`Element`** (`element.prisma`) — a question-bank item owned by a `User`; versioned via `version`/`originalId`; `type: ElementType`; options live in a typed `Json` field.
- **`ElementInstance`** — a _placement_ of an Element inside an activity. `type: ElementInstanceType` = `LIVE_QUIZ | PRACTICE_QUIZ | MICROLEARNING | GROUP_ACTIVITY`. It **snapshots** `elementData`/`options` at publication time and accumulates `results` — editing the source Element does not change published instances.
- Grouping differs by activity: **`ElementStack`** (ordered instance group) for PracticeQuiz/MicroLearning/GroupActivity; **`ElementBlock`** (with scheduling status) for LiveQuiz only.

`ElementType`: `SC, MC, KPRIM, FREE_TEXT, NUMERICAL, CONTENT, FLASHCARD, SELECTION, CASE_STUDY`. Type-specific behavior is dispatched in `packages/graphql/src/services/stacks.ts` (correctness: `evaluateChoicesAnswerCorrectness`; per-type grading and response-format branches). Pure scoring math is in `packages/grading/src/index.ts`: `gradeQuestionSC`, `gradeQuestionMC` (hamming-distance partial credit), `gradeQuestionKPRIM` (0 wrong → full, 1 wrong → half, else 0), `gradeQuestionNumerical`.

## Chatbot response examples

`Chatbot` has at most one `ResponseExampleSet`. Each set owns current,
mutable `ResponseExample` rows scoped by exact `chatMode`, plus
`ResponseExampleEvidenceReference` rows that retain source, chunk, content-hash,
and citation-anchor lineage without storing source bodies. A response example
has one of the statuses `CANDIDATE`, `APPROVED`, `NEEDS_REVIEW`, or `REJECTED`.

Review edits update the current row; there is no revision history. How chat uses
them is described in [Chat platform](./chat-platform.md#owner-governed-response-examples).

## Course chatbots

A `Chatbot` belongs to one `User` and one `Course`. Its status is `DRAFT`, `PENDING_APPROVAL`, `REJECTED`, `PUBLISHED` or `PAUSED`. Participants reach only a published chatbot, and only with a `Participation` in its course.

Edits to a published chatbot collect in `draftConfig` and go live when an administrator approves that exact `revisionVersion` ([ADR 0043](./adr/0043-review-chatbot-revisions-before-activation.md)). `saveChatbotRevision` is the only write path. Approval of a chatbot is separate from the account's AI access. Modes, models and credits are described in [Chat platform](./chat-platform.md) and [Chat models and credits](./chat-models-and-credits.md).

## Activities

Four activity models in `quiz.prisma`: `LiveQuiz` (formerly "session" — `originalId` and old code names survive), `PracticeQuiz`, `MicroLearning`, `GroupActivity` (plus `GroupActivityInstance`, parameters/clues). The Prisma **view** `UserActivities` unifies all four for listing.

Lifecycle enums:

| Enum                 | Values                                               | Applies to           |
| -------------------- | ---------------------------------------------------- | -------------------- |
| `PublicationStatus`  | DRAFT, SCHEDULED, PUBLISHED, ENDED, GRADED, TEMPLATE | all four activities  |
| `ElementStatus`      | DRAFT, REVIEW, READY                                 | Element              |
| `ReviewStatus`       | INCOMPLETE, REVIEWED, MODIFIED_AFTER_REVIEW          | activity review flow |
| `ElementBlockStatus` | SCHEDULED, ACTIVE, EXECUTED                          | LiveQuiz blocks      |
| `AccessMode`         | PUBLIC, RESTRICTED                                   | LiveQuiz             |

`ElementStatus` is manually controlled advisory metadata on an Element. `DRAFT`
means unfinished, `REVIEW` means review requested, and `READY` means considered
reusable. New Elements default to `READY`. The value does not gate activity use,
auto-transition, reset after an edit, or imply reviewer assignment or approval;
users with at least read access retain the deliberate permission to change it.
This is separate from activity `PublicationStatus` and the activity
`ReviewStatus` flow.

Scheduled publication/ending is executed by the Hatchet general worker — without it, SCHEDULED activities never go live (see [Async & Workers](./async-and-workers.md)).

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
