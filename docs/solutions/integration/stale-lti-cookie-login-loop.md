---
type: Solution
title: 'An old LTI cookie can cause a login loop'
description: An LTI cookie that outlives its token takes precedence over the participant session and sends the participant back to login.
module: participant-authentication
date: 2026-09-07
problem_type: integration
severity: medium
symptoms:
  - 'Course-to-chatbot navigation returns to login despite a participant session'
root_cause: The LTI cookie outlived its JWT and took precedence over the participant session
tags: [authentication, lti, cookies, pwa]
---

# An old LTI cookie can cause a login loop

## Key points

- **Symptom:** a participant can open a course, but opening its chatbot leads back to the login. Opening the chatbot directly works.
- **Cause:** the LTI cookie lived longer than the token inside it, and it has priority over the normal session.
- **Fix:** a successful login deletes the cookie, and new cookies expire after five minutes like their token.
- An invalid LTI state must never silently continue as another signed-in participant.
- The loop says nothing about missing course access.

## Problem

[getParticipantToken](../../../apps/frontend-pwa/src/lib/getParticipantToken.ts) checks the LTI state before the existing session. The token expired after five minutes, but the cookie lasted for the whole browser session. After a normal login, the old cookie still led to the failing LTI path.

## Solution

- The shared login helper in [accounts.ts](../../../packages/graphql/src/services/accounts.ts) deletes the cookie after a **successful** login. A failed login leaves it alone.
- The [LTI service](../../../apps/lti/src/index.ts) sets a five-minute lifetime and an explicit root path.
- The [login form](../../../apps/frontend-pwa/src/pages/login.tsx) waits for the navigation and leaves its loading state even if the navigation fails.

## Prevention

- To reproduce it, use a session cookie on the **shared domain** with an expired token. A cookie for a single host never reaches the PWA.
- Check three things: a failed login keeps the cookie, a successful one deletes it with the same domain and path, and the way from the course to the chatbot works afterwards.
