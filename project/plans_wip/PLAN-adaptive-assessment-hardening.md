# Adaptive assessment integration hardening

Goal: complete the first named adaptive diagnostic assessment flow from the assessment PWA, without opening standard practice or changing live-quiz assessment grading. Base: merged #7279 (`efd615015ad94a492fd1601482432b14ad962235`).

- Scope: Participant entry, invitation/account and Edu-ID scope on all adaptive participant commands, publication-bound acknowledgment; course-admin retention; student discovery/results, correct hosts/preview; engine timeout handling and export consistency.
- Non-goals: grading or assessment credentials from diagnostic estimates, changing normal practice retakes, production rollout, real-student fixtures or retroactive identity changes. Existing live quiz policy remains authoritative.
- Verification: focused auth/attempt/retention and UI regression tests, schema generation, checks; private engine and real Edu-ID explicitly distinguish verified/not verified. Test with disposable data only.

## Verification status

- Frozen dependency install, workspace dependency build, generated public SDL, GraphQL/PWA/Manage/Playwright typechecks passed on the implementation worktree. CSV rows (4 cases) and launch routing (2 cases) passed.
- Private Catalyst engine built from local authorized `origin/main` e12ca09a; a fresh, marked disposable PostgreSQL 15 database migrated using the repository guard. All 18 engine-backed assessment tests passed twice, including the final diagnostics guard and worker sweep.
- The new Playwright test requires both separately configured app/API hosts (`URL_ASSESSMENT_PWA`, `PLAYWRIGHT_ASSESSMENT_API_URL`), a private engine and a disposable test database. Not executed here. It mints the same-shaped test session as existing assessment tests; real Edu-ID remains a separate staging check.
- No production/staging DB, release, deployment, flag, or student data used. Full CI, 400-person failure/load simulation, actual assessment PWA image smoke, privacy-policy confirmation and #7215/#7264 combined revision acceptance are rollout gates.
