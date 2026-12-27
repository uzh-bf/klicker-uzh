---
name: verify
description: Prove a KlickerUZH change by running the real app and using it as a lecturer or student would. Use before committing or reporting done on any change that alters what a running app does, and when asked to verify, try out, or demo a change.
---

# Verify

Use the changed app, and show what it did. This skill covers the running app only; [`klicker-testing-verification`](../klicker-testing-verification/SKILL.md) picks the automated tests and holds the pre-PR checklist.

## 1. List what to prove

Read the whole change: the diff against its PR base, plus uncommitted work. Write one line per changed behavior: who does what, where, and what they should now see. Add at least one **counter-case** per behavior: an input, role, or state that should be refused or look different.

Done when every changed file is behind a line or named as having no effect on a running app. If no file has one (docs, CI, types, tests), say so and stop here.

## 2. Start the app

From a host shell, start only the profiles the change needs:

```bash
devrouter ensure <checkout> --profile manage,pwa --json
```

| The change touches                        | Profile                                        |
| ----------------------------------------- | ---------------------------------------------- |
| Lecturer UI, or the API behind it         | `manage`                                       |
| Student UI                                | `pwa`                                          |
| Publishing, running, or answering quizzes | `manage,live-quiz`                             |
| Chat                                      | `chat`, plus `ai` for answers, `mcp` for tools |
| Edu-ID login                              | add `eduid`                                    |

A new worktree has an empty database. Add `--initialize-new` to its first `ensure` only; the [initialization contract](../../../.devcontainer/README.md#fresh-disposable-database-initialization) explains why a failed attempt cannot be repeated.

Done when `ensure` succeeds. If it fails, switch to [`klicker-environment-doctor`](../klicker-environment-doctor/SKILL.md). If the app still cannot start, report the change as **not verified** and name the blocker; passing tests do not change that.

## 3. Use it

Drive the browser with `npx agent-browser@0.32.2`. Log in with the seeded accounts in [AGENTS.md](../../../AGENTS.md#test-credentials-local-seeded-db-only).

Go through every line from step 1 by clicking from the start page, the way the user gets there. Then try each counter-case. Take a screenshot of each result and open it: a page can pass a text check and still look broken.

When the change writes data, reload the page and confirm that the result is still there.

Done when every line and counter-case has a screenshot or output that shows its result. Fix what fails and repeat that line from the start.

## 4. Report and stop

For each line: what you did, what you saw, and the evidence. List separately what you could not check and why. Mention anything slow, flaky, or odd that you noticed on the way, even outside the change.

Then stop the runtime if you started it: `devrouter stop <checkout>`.
