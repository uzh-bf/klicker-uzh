---
type: Auth Model
title: Auth Model
description: Login flows for lecturers and participants, origin-based cookie selection in the backend, JWT scopes, and LTI launch rules.
timestamp: '2026-12-22'
tags:
  - backend
  - auth
  - security
---

# Auth Model

**The backend decides by the request's `Origin` header which login cookie it reads.** `jwtMiddleware` (`apps/backend-docker/src/app.ts`) compares the origin with `APP_MANAGE_SUBDOMAIN`, `APP_CONTROL_SUBDOMAIN` and `APP_STUDENT_SUBDOMAIN` (defaults `manage`, `control`, `pwa`):

| Request origin                      | Cookies tried, in this order                                                  |
| ----------------------------------- | ----------------------------------------------------------------------------- |
| manage, control                     | `next-auth.session-token`                                                     |
| pwa                                 | `participant_token`, `temporary_participant_token`, `next-auth.session-token` |
| assessment (`ASSESSMENT_MODE=true`) | `next-auth.participant-session-token`                                         |

A `Bearer` header is always the last fallback. Live quizzes in assessment mode depend on it. The token is verified with `verifyJWT(token, APP_SECRET)`. **An invalid token gives an anonymous context instead of an error.**

For local setups this means that all apps and the backend need the same `APP_SECRET`, and that the cookie domain must match the origin.

## Key points

- Lecturers (`User`) sign in with Edu-ID or a delegated login. Students (`Participant`) use a password, magic link, Edu-ID, LTI 1.3 or a temporary account.
- All apps and the backend must share `APP_SECRET`, and cookie domains must match the origin. A mismatch looks like "not signed in" and logs no error.
- LTI 1.1 is retired. Verify every LTI launch before it reaches account resolution.
- A signed-in participant may still be blocked until the data-use questions are answered.
- Return targets, LTI targets and MCP tool results are untrusted input. Each layer validates them itself.
- Authentication ends at the GraphQL context. Permissions are checked in the [API layer](./graphql-api-layer.md).

## Lecturer login (`apps/auth`)

Auth.js (NextAuth) runs with JWT sessions and a custom `encode`, so that the backend can verify the same token. The configuration is in `apps/auth/src/pages/api/auth/[...nextauth].ts`.

- **Edu-ID OIDC** (`EduIDLecturerProvider`) is available only when `EDUID_CLIENT_SECRET` is set. The session gets the scope `ACCOUNT_OWNER`. The devcontainer uses a local OIDC mock when the profile includes `eduid`.
- **Delegated login** (`CredentialsProvider`) checks `User.shortname` and a `UserLogin` record. The login's `UserLoginScope` becomes `token.scope`, on the ladder `ACCOUNT_OWNER > FULL_ACCESS > SESSION_EXEC > READ_ONLY`. The [API layer](./graphql-api-layer.md#three-layer-authorization) enforces it per field.

The scope `EDUID` appears only in participant sessions.

**Missing Edu-ID attributes are usually not a code problem.** The provider requests `openid email profile https://login.eduid.ch/authz/User.Read`. `profile` releases the names, `User.Read` the `swissEduPerson*` and affiliation claims. With `idToken: true`, NextAuth reads only the ID token. Which attributes it contains is configured per claim in the AAI Resource Registry, outside this repository. Edu-ID ignores the `claims` request parameter. `EDUID_FETCH_USERINFO=true` also calls the UserInfo endpoint and merges its claims; it is off by default.

The cookie domain is the auth URL without its first subdomain label, so all apps under that domain share the session. The **Catalyst** flag comes from the Edu-ID affiliations: any `uzh.ch` or `usz.ch` affiliation counts (`packages/util/src/auth.ts:reduceCatalyst`).

## Participant login (`apps/frontend-pwa`)

| Method                | How it works                                                                                                                  |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Username and password | The login mutation sets `participant_token`. The PWA also sends the token as Bearer from `sessionStorage`                     |
| Magic link            | `sendMagicLink` signs a 15-minute JWT and emails `${APP_ORIGIN_PWA}/magicLogin?token=…`; that page exchanges it for a session |
| Edu-ID                | A separate NextAuth configuration in the same auth app (`EduIDParticipantProvider`), also behind `EDUID_CLIENT_SECRET`        |
| Temporary (anonymous) | The cookie `temporary_participant_token` with the role `TEMPORARY_PARTICIPANT`                                                |
| LTI 1.3               | `apps/lti`, described below                                                                                                   |

**The same email address can belong to two participant accounts**, one manual and one SSO, because it is unique only per login type (`@@unique([email, isSSOAccount])`, see [Data and migrations](./data-and-migrations.md#schema-level-gotchas)).

### LTI launch

- ltijs keeps the launch state in the browser's `localStorage`. A launch inside an LMS frame therefore works when third-party cookies are blocked. A launch that was started in another browser fails, and there is no development mode that skips this check.
- The launch continues on `/handoff`, which issues a five-minute KlickerUZH token as `?jwt=` and as the `lti-token` cookie. Each launch can use it once. Other services, such as e-learning, also sign users in through this output, so **its shape is a contract**.
- The target comes from the custom claim `klicker_redirect_to`, or else from the query `redirectTo`. There is no fallback from the environment. The first source that is present decides, and an invalid value ends the launch.
- Target hosts must equal, or be a subdomain of, `COOKIE_DOMAIN` or `DF_DOMAIN` (`apps/lti/src/launchTarget.ts`). Never match by substring.

**LTI 1.1 is retired. Do not bring it back without signature verification.** The old path took a login identity from an unauthenticated form. `resolveOrCreateParticipantForLti` (`packages/graphql/src/services/accounts.ts`) now rejects every launch whose `scope` is not `LTI1.3`.

That function first matches `ssoId` and then `Participant.email`, and does both **before** it looks at `allowCreate`. `allowCreate: false` therefore prevents new accounts but not a login to an existing one. Verify a launch before you call the function.

### LTI failure diagnostics

Failed launches write `lti_request_failed` JSON records to stderr, independent of `DEBUG`. They contain status, route and method categories, `Sec-Fetch-*` values, an Origin class, and whether token and state were present. They never contain tokens, URLs or user data. Unknown errors appear as `UNCLASSIFIED_ERROR` and need a controlled reproduction.

```bash
kubectl -n <namespace> logs -l app.kubernetes.io/component=lti -c lti \
  --since=15m --timestamps --prefix --tail=-1 |
  rg 'lti_request_failed|lti_provider_error|lti_origin_compatibility'
```

Reading `INVALID_STATE`:

- An empty recovered state means that the browser recovery failed. A second callback after the first recovery page causes the same.
- A non-empty state can still be invalid or expired.
- If no record exists, the failure happened in the browser. Check its console.

Some browsers send `Sec-Fetch-Site: none` on the recovery form. The service treats that as `same-origin` only when the Origin header equals the configured tool origin and a recovered state is present (`lti_origin_compatibility`). ltijs still verifies state, token and nonce. The first launch response sends `Referrer-Policy: origin` so that the form can supply its Origin. Do not load cross-origin resources on the recovery page.

### LTI chatbot entry

Direct Chat targets and PWA targets of the form `/course/:courseId/chatbot/:chatbotId` both enter Chat's `/auth/lti` route. The LTI service signs the course and chatbot IDs into the five-minute token. Chat and the backend check that binding, the issuer, the expiry and the scope before they change an account or participation. Assessment courses and unpublished or mismatched chatbots are rejected.

The participant is resolved in this order:

1. an existing valid participant session;
2. an existing account that matches the LTI identity, without creating one;
3. a guest who is limited to the course, when no account matches.

An ambiguous match or an infrastructure error denies the launch. A current session never links the LMS identity to the account. A missing participation is created with `isActive=false`, and existing leaderboard choices stay as they are. Guest history does not move to an account.

The decision uses the persisted operation `LoginParticipantForLtiChatbot`, so deploy the backend before Chat, and deploy the LTI service together with Chat. Tokens without the binding are rejected. Existing OLAT links keep working. An existing route does not prove a working login; test the complete launch after a release.

## Lecturer MCP and Manage assistant

`apps/mcp-lecturer` is an internal service for the Manage assistant. It is not an OAuth-protected public MCP server.

1. Chat verifies the lecturer's `next-auth.session-token` and mints a five-minute token with `purpose: lecturer-mcp` (`apps/chat/src/lib/server/mcpAuthMint.ts`).
2. The session scope decides the MCP scope:

   | Session scope                  | MCP scope                  |
   | ------------------------------ | -------------------------- |
   | `ACCOUNT_OWNER`, `FULL_ACCESS` | `manage:read manage:draft` |
   | `SESSION_EXEC`, `READ_ONLY`    | `manage:read`              |
   | `OTP`                          | Rejected                   |
   | Missing or unknown             | `manage:read`              |

3. The service registers each tool with the scope from `LECTURER_MCP_TOOL_POLICIES`. A read-only session does not see the draft tools at all.
4. Tool queries apply the lecturer's object permissions. Draft tools only return a signed proposal. The lecturer confirms it in chat, and the save runs under their own session, so the GraphQL permissions stay the final check. A confirmed proposal writes an `AuditLogEntry`.

**Tool results are untrusted data.** Shared questions could contain instructions for the model. `fenceToolSetResults` wraps every tool result in markers with a random value per request, and the system prompt tells the model to treat the content as data and never to repeat the markers. This lowers the risk but does not remove it.

The fenced text also reaches the browser. Code that parses tool output must call `unfenceToolResultText` (`apps/chat/src/services/toolFenceSyntax.ts`) first, or proposal cards disappear without an error. The student MCP path has no fencing; it parses results itself and builds its own prompt text.

Known limits:

- The token has no audience claim and always carries `role: USER`, also for administrators.
- `MCP_LECTURER_JWT_SECRET` and `MCP_STUDENT_JWT_SECRET` fall back to `APP_SECRET`, which is what the environments use until their secret has the key.
- When you set the lecturer secret, chat and the service must read **the same key**. Otherwise every request fails with 401.
- The student secret cannot differ from `APP_SECRET` yet, because the student service forwards the caller's token to the GraphQL API.
- There is no lecturer-MCP NetworkPolicy in the chart.

External MCP access needs its own design: OAuth discovery, audience-bound tokens, client registration, consent and rate limits.

## Participant account completion

**A valid participant session does not mean that the account may use the API.** The participant must also have accepted the current data-use disclosure and answered the research and Learning Analytics choices (`isParticipantDataUseComplete`). The `participantAccountGate` Pothos plugin checks this before protected root fields. An explicit list keeps login, own profile and completion reachable. The PWA redirects to `/account/data-use` on `PARTICIPANT_DATA_USE_COMPLETION_REQUIRED`.

- Every save sends the disclosure version that was displayed and the expected revision. An outdated page must reload.
- Research is preselected on the creation form; Learning Analytics needs an explicit answer. These defaults never apply to existing accounts.
- Withdrawing from analytics records the choice and a cleanup request in one transaction. The confirmation does not mean that data was already deleted.
- With `ASSESSMENT_MODE=true`, `deleteParticipantAccount` rejects self-deletion on the server.

The meaning of the choices is in the [Domain model](./domain-model.md#participant-data-use-choices).

## Login return targets

Return targets are untrusted input. Each layer validates them on its own:

| Page            | Accepts                                             | Otherwise                  |
| --------------- | --------------------------------------------------- | -------------------------- |
| Manage login    | The exact `NEXT_PUBLIC_MANAGE_URL` origin           | Manage root                |
| PWA login       | Its own origin and the exact `NEXT_PUBLIC_CHAT_URL` | PWA root                   |
| Chat `/noLogin` | The exact `NEXT_PUBLIC_CHAT_URL` origin             | PWA login without a target |
| Auth `/student` | Hosts in `AUTH_STUDENT_ALLOWED_HOSTS`               | `400 Invalid redirect URL` |

- **The PWA's own origin depends on the build.** The regular build uses `NEXT_PUBLIC_PWA_URL`, the assessment build `NEXT_PUBLIC_ASSESSMENT_URL`. Using the regular origin in assessment mode sends students to a site where they cannot sign in.
- A `400` from `/student` can mean that the host is missing from the allowlist.
- An HTTPS `NEXTAUTH_URL` requires HTTPS targets. `AUTH_SECURE_COOKIES` overrides that.

## Audience dispatch in the auth service

**The audience of a login attempt cannot change between start and callback.** One NextAuth route serves participants and lecturers, and `apps/auth/src/lib/dispatch.ts` chooses the configuration strictly:

- **A callback** resolves its audience only from the state cookie. The cookies are named per audience and encrypted with a key derived from their name, so a participant cookie cannot be read as a lecturer cookie. Unless exactly one cookie matches, the user lands on `/restart`. There is no default to lecturer.
- **A sign-in or sign-out** reads the `participant=true` query parameter. Delegated login is always a lecturer login.
- Audience and target parameters on a callback are removed before NextAuth runs.

A verified participant attempt that fails restarts as a participant attempt. One browser can hold one attempt per audience; a second attempt for the same audience replaces the first.

`GET /api/student-session` always uses the participant configuration. It answers `200` with `participant: null` when nobody is signed in, and `503` when the lookup failed, so an outage does not look like a logout. Use `useStudentSession()` in the assessment UI instead of `useSession()`.

Auth telemetry logs one JSON line per event with action, audience and outcome, and no tokens, cookies or full destinations.

## Where authorization happens

Authentication only puts a verified `user` on the GraphQL context. Roles, login scopes, object permissions and sharing are checked per field in the [GraphQL API layer](./graphql-api-layer.md).
