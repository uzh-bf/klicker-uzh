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

**The non-obvious core: the backend chooses which auth cookie to read based on the request's `Origin` header.** `jwtMiddleware` (`apps/backend-docker/src/app.ts`) inspects `req.headers.origin` against the `APP_MANAGE_SUBDOMAIN`/`APP_CONTROL_SUBDOMAIN`/`APP_STUDENT_SUBDOMAIN` env vars (defaults `manage`/`control`/`pwa`):

| Request origin                      | Cookie(s) tried, in order                                                       |
| ----------------------------------- | ------------------------------------------------------------------------------- |
| manage / control                    | `next-auth.session-token`                                                       |
| pwa                                 | `participant_token` → `temporary_participant_token` → `next-auth.session-token` |
| assessment (`ASSESSMENT_MODE=true`) | `next-auth.participant-session-token`                                           |

A `Bearer` authorization header is always the final fallback (assessment live-quiz mode depends on it — marked `DO NOT TOUCH` in the source). Whatever token is found is verified with `verifyJWT(token, APP_SECRET)`; failure just yields an unauthenticated context, not an error. Consequence for local setups: apps and backend must share `APP_SECRET`, and cookie domains must match the origin the backend expects — this is why the Traefik `*.klicker.com` path mirrors production more faithfully than raw localhost.

## Lecturer login (`apps/auth`)

NextAuth (Auth.js) with `@auth/prisma-adapter`, JWT session strategy with a custom `encode` (so the backend can verify the same token), configured in `apps/auth/src/pages/api/auth/[...nextauth].ts`. Two provider groups:

- **Edu-ID OIDC** (`EduIDLecturerProvider`) — only registered when `EDUID_CLIENT_SECRET` is set; scope is `openid email profile https://login.eduid.ch/authz/User.Read`, following the SWITCH integration guide (`profile` is what releases `given_name`/`family_name`, `User.Read` the `swissEduPerson*` and affiliation claims). The devcontainer registers it against a local OIDC mock when the profile includes `eduid`. Without credentials, use delegated login.
- **Delegated login** (`CredentialsProvider`) — authenticates against `User.shortname` + a `UserLogin` record. Each `UserLogin` carries a `UserLoginScope` that ends up as `token.scope` in the JWT callback: the ladder `ACCOUNT_OWNER > FULL_ACCESS > SESSION_EXEC > READ_ONLY` is enforced field-by-field in the API layer ([three-layer auth](./graphql-api-layer.md)). Edu-ID lecturer sessions get `ACCOUNT_OWNER`; the scope `EDUID` appears only in participant sessions.

Both edu-ID providers set `idToken: true`, which makes NextAuth build the profile from the ID token alone and never call the UserInfo endpoint. Whether a given attribute reaches the ID token is a per-claim setting in the AAI Resource Registry, not something this repository controls, and edu-ID does not advertise `claims_parameter_supported`, so the `claims` request parameter in the provider config is not honoured — the requested scopes plus the Resource Registry settings decide everything. `EDUID_FETCH_USERINFO=true` also calls UserInfo and merges its claims over the ID token (off by default).

The NextAuth cookie domain is derived by stripping the first subdomain label from the auth URL, so the session cookie is shared across `*.klicker.com`-style app domains. The **Catalyst** flag is computed from Edu-ID affiliations (`packages/util/src/auth.ts:reduceCatalyst` — any `uzh.ch`/`usz.ch` affiliation).

## Participant login (`apps/frontend-pwa`)

- **Username/password** — PWA `LoginForm` → login mutation → `participant_token` cookie; the PWA Apollo client additionally sends the token as `Bearer` from sessionStorage.
- **Magic link** — `services/accounts.ts:sendMagicLink` signs a 15-minute JWT and emails `${APP_ORIGIN_PWA}/magicLogin?token=…`; the `magicLogin` page exchanges it via `LoginParticipantMagicLinkDocument` (`loginParticipantMagicLink`).
- **Edu-ID for participants** — separate NextAuth config in the same auth app (`EduIDParticipantProvider`), same `EDUID_CLIENT_SECRET` gating.
- **Temporary (anonymous)** — `temporary_participant_token` cookie, role `TEMPORARY_PARTICIPANT`.
- **LTI 1.3 only** — `apps/lti` (ltijs 7). ltijs keeps the OIDC launch state in the browser's `localStorage` instead of cookies, so a launch inside an LMS iframe works when the browser blocks third-party cookies, and a launch posted from another browser fails state validation. There is no dev mode that skips this check. The launch then continues on the same-origin `/handoff` route, which issues the 5-minute KlickerUZH LTI token as `?jwt=` and the `lti-token` cookie; each launch can use it once, within 5 minutes. Other services, such as e-learning, also sign users in through this output, so its shape is a contract. Launch targets resolve in strict precedence `custom claim (klicker_redirect_to)` → `query redirectTo`, with **no env fallback**; validation fails closed on the first present-but-invalid source and checks URL hostnames exact/subdomain against `COOKIE_DOMAIN` and `DF_DOMAIN` — never substring matching (`apps/lti/src/launchTarget.ts`).

**LTI 1.1 is retired and must not be reintroduced without signature verification.** The removed path derived a login identity from an unauthenticated form POST; no OAuth 1.0a signature was ever checked. `resolveOrCreateParticipantForLti` (`packages/graphql/src/services/accounts.ts`) now rejects any launch whose `scope` is not `LTI1.3`, so the trust boundary is enforced server-side rather than by the absence of a caller.

Two related properties of that resolver are worth knowing before changing it: it resolves by `ssoId` and then falls back to matching `Participant.email`, and both happen **before** the `allowCreate` gate — so `allowCreate: false` constrains account creation only, never account resolution. Any new launch path must therefore be verified before it reaches this function, not inside it.

Note the account-duplication trap: participant emails are only unique per auth mode (`@@unique([email, isSSOAccount])` — details in [Data & Migrations](./data-and-migrations.md)).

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

Both direct Chat launch targets and existing PWA `/course/:courseId/chatbot/:chatbotId`
targets enter Chat's `/auth/lti` route. The LTI service signs the resolved course
and chatbot IDs into the five-minute handoff. Chat and the backend login operation
verify that binding, the LTI issuer, expiry and scope before changing account or
participation state. Assessment courses and unpublished or mismatched chatbots
are rejected.

Identity precedence is a valid existing participant session, then the existing
LTI account resolver with account creation disabled, then a course-scoped guest
when there is no matching account. A current session never relinks the LMS identity
as a side effect. Ambiguous matches and infrastructure errors deny the launch.
Missing participation is created with `isActive=false`; existing leaderboard
preferences remain unchanged. Guest history is not transferred to an account.

The account decision uses the persisted `LoginParticipantForLtiChatbot` operation.
Deploy the backend operation before Chat starts using it, and deploy the LTI
service's signed binding with the Chat consumer. Old unbound handoffs are rejected;
existing OLAT link shapes remain supported. Validate the complete coordinated
release rather than treating route presence as proof of working authentication.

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

Authentication (this page) only puts a verified `user` on the GraphQL context. All authorization — role gates, scope ladder, object-level permissions, sharing grants — is enforced per-field in the API layer; see [GraphQL API Layer](./graphql-api-layer.md).
