---
type: Solution
title: 'Login helpers must wait until React controls the form'
description: Gate student password logins on a client-only Next.js node so fills cannot land before the page bundle takes over the form.
module: playwright
date: 2026-09-16
problem_type: test_failure
severity: high
symptoms:
  - 'A student login times out on the homepage assertion although the credentials are correct.'
  - 'The failure screenshot shows the empty login form with required-field validation errors on both inputs.'
  - 'The trace contains no GraphQL request for the login mutation.'
root_cause: The login helpers filled the server-rendered login form before the client bundle hydrated, so React never saw the values and the submit then failed client-side validation without sending a request.
tags: [playwright, hydration, nextjs, login, flaky-tests]
---

# Login helpers must wait until React controls the form

## Key points

- **Symptom:** a student login times out. The screenshot shows an empty form with "required" errors, and no login request was sent.
- **Cause:** the test filled the server-rendered form before React had taken it over, and the values were lost.
- **Fix:** `waitForClientHydration` waits for `#__next-route-announcer__` before the form is filled.
- A visible and editable field is not yet interactive. Playwright's own waiting does not detect this.
- A longer timeout does not help.

## Problem

The login page is rendered on the server, so its fields are usable before the client code has loaded. On a slow start, the test types into them too early. React then starts with empty values, and the submit fails the "required" check.

The trace of [the failed run](https://github.com/uzh-bf/klicker-uzh/actions/runs/35004685541) confirms the order. The fields were filled about 0.2 s before the client code was active, and the network log contains no GraphQL request. A small local test with delayed hydration shows the same result.

The [LTI login loop](../integration/stale-lti-cookie-login-loop.md) looks similar but is different, because a request is sent there.

## Solution

`waitForClientHydration` is in `playwright/util/authSession.ts`. Next.js creates the announcer element only in the browser, so its presence proves that the client code runs. The Pages Router uses a `p` and the App Router a `div`, so the helper looks only at the ID.

`loginStudentPassword` and both student fixtures call it. Lecturer logins use a prepared session cookie and are not affected.

## Prevention

Before a helper fills any server-rendered form, wait for an element that only the client creates. Do not add new fill-and-submit steps for the login page. Use the shared helpers.
