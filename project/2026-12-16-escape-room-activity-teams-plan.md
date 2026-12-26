# Escape Room activity teams (W5)

## Approval summary

**Why and what changes?** Lecture-hall escape rooms need teams that form on the spot, without Klicker accounts or course enrolment. A Group Activity with Escape Room mode gets a team source setting. "Activity teams" lets anyone with the activity link, and the PIN if one is set, create or join a team by team code. Course groups stay the default and keep today's behavior.

**Scope.** Roadmap card C, ruled 2026-11-08 as recommended (`project/2026-11-07-classroom-escape-rooms-plan.md`), and the spring scope ruling of 2026-12-16 (W5 in, W6 later). Group Activity only. Live Quiz and individual modes are untouched.

**Done when.** Authorization tests cover a token from another activity, a removed team, a course-group member, and a logged-in student; team-code joins are rate limited; team size and name length are capped; the retention job deletes expired activity teams; the attempt has exactly one owner by check constraint; a mobile browser run shows join, play and the projector lobby with PIN.

## Data protection by design

| Decision | Choice | Why |
| --- | --- | --- |
| Identity | A member is a random UUID bound to one team of one activity. No name, email, IP or user agent is stored. | Data minimisation; the lecture needs teams, not people. |
| Token | Signed JWT `{ sub: memberId, role: ACTIVITY_TEAM_MEMBER, groupActivityId, teamId }` in its own cookie `escape_team_token`, expiring one day after the activity ends. | Scoped to one activity; never accepted where a participant is required. |
| Logged-in students | Join as anonymous members too; the member is never linked to their account. | No cross-linking of anonymous play to a person. |
| Team names | Free text, 2–30 characters, with a "no real names" hint; lecturers rename or remove teams. | Names are shown on the projector. |
| Join abuse | Team codes are 6 characters from an unambiguous alphabet; joins and PIN checks are rate limited per activity in Redis, keyed by a salted hash of the client IP with a 10-minute TTL. The IP itself is never persisted. | Guessing protection without storing network identifiers. |
| Retention | Teams, members, attempts and their stage responses are deleted 30 days after the activity ends (card C). Per-stage debrief counts on the Escape Room stay; they hold no identity. | Card C ruling. |
| Learning analytics and research | Activity teams are excluded: no `Participant`, no `QuestionResponse`, no course points, no leaderboard. Only aggregate counts reach the dashboard and CSV export. | Matches the visitor rule: aggregated data only. |
| Exports | CSV rows carry the team name and outcomes, never member ids. | Same as above. |

## Design

- **Schema (one generated migration plus one hand-written check constraint).** `GroupActivity.escapeTeamSource` enum `COURSE_GROUPS | ACTIVITY_TEAMS` (default `COURSE_GROUPS`) and `escapeJoinPin String?`. New `ActivityTeam { id, groupActivityId, name, code, createdAt }` with `@@unique([groupActivityId, code])` and `@@unique([groupActivityId, name])`, and `ActivityTeamMember { id, teamId, createdAt }`. `EscapeRoomAttempt.activityTeamId` with `@@unique([activityTeamId, groupActivityId])`. The check constraint requires exactly one of `participantId`, `groupId`, `activityTeamId`.
- **Auth.** The backend JWT middleware reads `escape_team_token` on the PWA origin only when no participant token is present and puts it in a separate `ctx.activityTeamMember`; `ctx.user` stays unset, so every existing participant resolver rejects it. New Pothos auth scope `activityTeamMember` checks token, activity and team on every call and that the team still exists.
- **GraphQL.** Public: `escapeRoomJoinInfo(groupActivityId)` (title, PIN required, team source, window). Mutations: `createActivityTeam(groupActivityId, name, pin?)`, `joinActivityTeam(groupActivityId, code, pin?)`, `leaveActivityTeam`. Member-scoped play reuses the group adapter (`groupEscapeRoomSubmissions.ts`) with the team as owner. Lecturer: `renameActivityTeam`, `removeActivityTeam` (deletes members and attempt), listed on the shared dashboard.
- **Caps.** At most 6 members per team and 200 teams per activity.
- **Grading.** Activity-team attempts never write group decisions or course points; ranking, debrief and mistake counts come from the attempt like other modes.
- **PWA.** `/escape/[groupActivityId]` join page (PIN, create team with name, or join by code), then the existing Group Activity escape view with the team as owner. The team code is shown in the header for teammates.
- **Manage.** Team source and PIN in the Group Activity wizard (behind the Escape Room switch and the lecturer beta preference); the projector lobby shows link, QR and PIN; the dashboard lists teams with rename and remove.
- **Retention.** `pruneEscapeRooms` gains a pass that deletes activity teams of activities ended more than 30 days ago.

## Test portfolio

| Risk | Level | Test |
| --- | --- | --- |
| Member token used outside its activity or team | GraphQL integration | foreign activity, removed team, wrong team |
| Course-group member or logged-in student reaches team play | GraphQL integration | both rejected without a member token |
| Two members submit the same stage | GraphQL integration | existing escape concurrency test extended to a team owner |
| Code or PIN guessing | GraphQL integration | rate limit trips after the threshold |
| Expired teams kept | service test | prune deletes teams past 30 days, keeps debrief counts |
| Non-escape Group Activities regress | existing | group GraphQL and Playwright suites |
| Mobile join flow | Playwright | create team, join by code on a second context, solve one stage, projector shows the team |

## Verification route

DB-backed GraphQL tests and Playwright run in CI. Browser evidence for the PR is captured from CI artifacts or a local devrouter run.

## Progress

- 2026-12-16: plan written; data-protection decisions recorded above.
- 2026-12-22: implemented and reviewed; CI pending. The independent review led to a forge-proof client address for the join limit, team counts in the delete and end dialogs, seats that follow an extended end date, and the beta gate on catalog imports of QR scans. Deviations from the plan:
  - The member token is separate from the user token and is read next to it, so a logged-in student can join anonymously.
  - The PIN is encrypted rather than hashed, because the projector and the wizard show it again.
  - `EscapeRoomConfig.retainedStageCounts` keeps the per-stage counts when teams are deleted.
  - Team answers are not added to the shared instance results.
  - All team members see all clues.
  - The join limit counts failed entries only, per hashed address and per activity. Creating a team without a PIN is bounded only by the cap of 200 teams.
