# External MCP client sign-in tests

Checks that an external MCP client can sign a lecturer in and use the lecturer
MCP server, and that everything else is refused.

## What runs

`globalSetup.ts` starts, on fixed local ports:

- a mock Edu-ID (`mockEduId.ts`, port 4312) whose login page lists two seeded
  lecturers,
- the production build of `apps/auth` (port 3010) with the OAuth server on, and
- the built `apps/mcp-lecturer` as its protected resource, on the address for
  external clients (port 7082) and the internal one (port 7081).

It generates the signing key and all secrets for each run and gives the second lecturer an
Edu-ID account and a course. The tests drive the browser with Playwright and
the protocol with the official MCP client.

The authorization server fetches client metadata documents only over https from
public addresses. `clientDocuments.mjs` is preloaded into the auth app and
answers those requests instead, with copies of the two documents Claude
publishes. If Claude changes them, update the copies.

## Specs

- `connect.spec.ts`: discovery, the hosted Claude callback, Claude Code's
  loopback callback on any port, tools, scopes and course access.
- `refusals.spec.ts`: wrong audience, expiry, issuer and type, missing PKCE,
  other redirect URIs, reused codes, revoked grants, clients that are not on
  the allowlist, delegated logins and the Manage assistant's own tokens.
- `bifrost.spec.ts`: two lecturers behind one open-source Bifrost gateway,
  which is registered as a static client. Each signs in through Bifrost's link
  and sees only their own courses, access renews, and a disconnected lecturer
  has to sign in again. It runs when `MCP_OAUTH_E2E_BIFROST` names the Bifrost
  binary (`/app/main` in the image that the workflow pins); CI always runs it.

A requirement that is not met yet belongs in a test with `test.fail()` right
before the expectation that cannot pass. The fix removes the `test.fail()`.

## Run it

You need PostgreSQL with the disposable `klicker_test` database, migrated and
seeded as in `.github/workflows/test-mcp-oauth.yml`. The setup refuses any
other database. From the repository root:

```bash
pnpm --filter '@klicker-uzh/auth^...' run build
pnpm --filter @klicker-uzh/mcp-lecturer run build
pnpm --filter @klicker-uzh/auth run build:test
DATABASE_URL=postgresql://klicker_test:klicker@localhost:5432/klicker_test \
  pnpm --filter @klicker-uzh/playwright run e2e:mcp-oauth
```

Set `MCP_OAUTH_E2E_CHROMIUM` to use an installed Chromium instead of
Playwright's own. Server logs are in `test-results/mcp-oauth-logs`.
