---
type: Decision Record
title: The auth app is the OAuth server for external MCP clients
description: External MCP clients reach the lecturer MCP with audience-bound OAuth tokens that apps/auth issues after an Edu-ID login, independent of any gateway.
timestamp: '2026-12-21'
tags:
  - auth
  - mcp
  - security
---

# 60. The auth app is the OAuth server for external MCP clients

Status: Proposed (2026-12-21)

## Context

The lecturer MCP accepts only tokens that the chat app mints for the Manage
assistant. External clients need a way to act for a lecturer. A gateway may sit
in front of the server, but the server must not depend on it: any client that
follows the MCP specification (2026-07-28) has to work.

Edu-ID cannot issue these tokens itself. Its tokens are not bound to a Klicker
MCP server, know nothing about Klicker scopes, and its clients are registered
by hand.

## Decision

- **`apps/auth` is the authorization server.** It signs the lecturer in with
  Edu-ID, asks for consent and issues its own tokens. Protocol handling comes
  from `oidc-provider`, not from code of ours.
- **The lecturer MCP is a plain resource server.** It verifies ES256 access
  tokens against the published keys and accepts only its own public URL as the
  audience. It never forwards a token.
- **Two listeners.** The public port accepts OAuth tokens only, the internal
  port chat-minted tokens only. An ingress can reach only the public one.
- **One app per audience, one hostname.** The lecturer and the student MCP stay
  separate apps, because their users, permissions, data access and load differ.
  They share a hostname with a path each, such as `/lecturer` and `/student`.
  Each path is its own OAuth resource, so a token for one is refused by the
  other. Each app has its own Ingress object and both use one TLS secret.
- **Personal Edu-ID logins only.** A delegated login is a shared password, so
  it cannot authorize an application.
- **Read tools only.** `manage:draft` is not offered: a proposal can only be
  confirmed in the Manage assistant.
- **Client identity.** Clients identify themselves by a Client ID Metadata
  Document from an allowlisted host, or are registered in configuration.
  Dynamic Client Registration stays off; the specification deprecates it.
- **Lifetimes.** Access tokens last 10 minutes. Refresh tokens rotate, and
  reuse of an old one ends the connection. A connection ends after 30 days.
- **Off by default.** Without a public URL and a signing key, the OAuth routes
  answer 404 and the public port is not opened.

## Considered options

- Let the gateway handle authentication and pass a user header: rejected
  because the server would then trust one product and be unsafe without it.
- Accept Edu-ID tokens directly: rejected for the reasons under Context.
- Merge both MCP servers into one app: rejected because a fault or load spike
  in one would affect the other, and no user needs both roles in one connection.
- Run a separate identity server such as Keycloak: rejected because it adds a
  service and a second account store for one audience.

## Consequences

- A gateway is an ordinary OAuth client. If it obtains one token per lecturer,
  per-lecturer permissions keep working behind it. A single shared token would
  give every user the same lecturer's data and must not be configured.
- Only one Ingress on the shared hostname carries the cert-manager issuer
  annotation. cert-manager ties a certificate to the Ingress that created it,
  so removing that Ingress means moving the annotation to the other one.
- The student MCP is not opened by this decision. It needs its own scopes and
  its own review first.
- `apps/auth` now stores grants, codes and refresh tokens in PostgreSQL. Codes
  and refresh tokens are stored as hashes only.
- An access token cannot be revoked before it expires.
- Lecturers signed in before the release must sign in again to connect an
  application.
- Lecturers cannot yet list or end their connections. That page, request rate
  limits at the ingress and a data protection review precede public release.
