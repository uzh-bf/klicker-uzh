---
type: Decision Record
title: The auth app is the OAuth server for external MCP clients
description: External MCP clients reach the lecturer MCP with audience-bound OAuth tokens that apps/auth issues after an Edu-ID login, independent of any gateway.
timestamp: '2026-12-26'
tags:
  - auth
  - mcp
  - security
---

# 60. The auth app is the OAuth server for external MCP clients

Status: Proposed (2026-12-26)

## Context

The lecturer MCP server accepted only tokens that the chat app mints for the
Manage assistant. External clients need a way to act for a lecturer. A gateway
may sit in front of the server, but the server must not depend on it: any
client that follows the MCP specification (2026-07-28) has to work.

Edu-ID cannot issue these tokens itself. Its tokens are not bound to a Klicker
MCP server and know nothing about Klicker scopes, and its clients are
registered by hand.

## Decision

- **`apps/auth` is the authorization server.** It signs the lecturer in with
  Edu-ID, asks for consent and issues its own tokens. The protocol comes from
  `oidc-provider`, which runs next to next-auth.
- **The lecturer's Klicker login is the only session that counts.** Every
  authorization asks for consent and belongs to the lecturer signed in at that
  moment.
- **Personal Edu-ID logins only.** A delegated login is a shared password, so
  it cannot connect an application.
- **Client identity.** Clients identify themselves by a Client ID Metadata
  Document from an allowlisted host, or are registered in configuration.
  Dynamic Client Registration stays off; the specification deprecates it. The
  consent page names the host behind the client and the redirect target,
  because a client chooses its own name.
- **Lifetimes.** Access tokens last 15 minutes. Refresh tokens rotate, and
  reuse of an old one ends the connection. A connection ends after 30 days.
- **The lecturer MCP server is a resource server.** It verifies ES256 access
  tokens against the published keys and accepts only its own public URL as the
  audience. It never forwards the client's token: for backend calls the token
  is exchanged for a short-lived one with a restricted scope.
- **Two listeners.** The public address takes access tokens only. The internal
  one also takes the tokens the chat app mints for the Manage assistant. An
  ingress reaches only the public one.
- **One app per audience, one hostname.** The lecturer and the student MCP stay
  separate apps, because their users, permissions, data access and load differ.
  They share a hostname with a path each, such as `/lecturer` and `/student`.
  Each path is its own OAuth resource, so a token for one is refused by the
  other. Each app has its own Ingress object and both use one TLS secret.
- **Off by default.** Without a public URL the OAuth routes answer 404 and the
  public address is not opened.

## Considered options

- Let the gateway handle authentication and pass a user header: rejected
  because the server would then trust one product and be unsafe without it.
- Accept Edu-ID tokens directly: rejected for the reasons under Context.
- Migrate all logins to Better Auth, which has its own OAuth server: rejected
  for now. That server needs a Better Auth session, so lecturer login would
  have to move first, while the rest of Klicker relies on its own session token
  and would gain little. Reconsider when next-auth 4 reaches its end of life,
  has a vulnerability without a fix, or blocks a Next.js major version.
- Run a separate identity server such as Keycloak: rejected because it adds a
  service and a second account store for one audience.
- Merge both MCP servers into one app: rejected because a fault or load spike
  in one would affect the other, and no user needs both roles in one connection.

## Consequences

- A gateway is an ordinary OAuth client. If it obtains one token per lecturer,
  per-lecturer permissions keep working behind it. A single shared token would
  give every user the same lecturer's data and must not be configured.
- A request without a `resource` parameter gets the lecturer MCP. That is only
  safe while it is the only resource, so it has to change before a second MCP
  uses this server.
- An access token cannot be revoked before it expires, so a connection that
  ends keeps working for up to 15 minutes.
- A client that loses the answer to a refresh has to ask the lecturer again,
  because its old refresh token is already used.
- Lecturers signed in before the release must sign in again to connect an
  application.
- Only one Ingress on the shared hostname carries the cert-manager issuer
  annotation. cert-manager ties a certificate to the Ingress that created it,
  so removing that Ingress means moving the annotation to the other one.
- The student MCP is not opened by this decision. It needs its own scopes and
  its own review first.
- A page to list and end connections, rate limits per lecturer and per client,
  an audit log and a data protection review precede public release.
