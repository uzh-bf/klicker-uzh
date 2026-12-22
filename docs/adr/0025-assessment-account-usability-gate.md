---
type: Decision Record
title: 'Assessment accounts remain unusable until required choices are complete'
description: An assessment account cannot be used until the required privacy choices are made.
status: accepted
---

# Assessment accounts remain unusable until required choices are complete

## Key points

- An account may be created or linked at login, but it stays blocked until the required choices are submitted.
- The backend marks such accounts in the session, every app respects the mark, and the PWA hosts the one page for the choices.
- The rule also covers older accounts. Without a recorded research decision, an account is never part of a research export.

## Context and decision

Assessment authentication may create or link an account before the participant
finishes the research, Learning Analytics, and privacy acknowledgement choices.
The account remains unusable until those required choices are submitted. Account
creation therefore does not require a temporary pre-account identity flow, while
the assessment entry path still requires explicit choices and never offers an
undecided submission state.

The same rule covers accounts created before the choices existed: the backend
marks an undecided account in its login session, every app honours the mark,
and the student PWA hosts the single gate page. An account without a recorded
research decision is never eligible for a research export.
