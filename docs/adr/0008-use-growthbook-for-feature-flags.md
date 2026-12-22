---
type: Decision Record
title: 'Use GrowthBook for shared feature flags'
description: Klicker uses one typed package and one GrowthBook project for flags in browsers and services.
---

# 8. Use GrowthBook for shared feature flags

- **Status:** Accepted — 2026-08-06; authorization constraint partially
  superseded by [ADR 0038](./0038-backend-enforced-feature-entitlements.md)
- **Deciders:** KlickerUZH maintainers

## Key points

- One package, `@klicker-uzh/feature-flags`, defines all flags. Missing or invalid configuration means `false`.
- Browsers use the public SDK endpoint, servers the internal one. Management keys never reach a browser, and email is never an attribute.
- A flag never replaces login, role, ownership or account approval. It can be an additional backend condition ([ADR 0038](./0038-backend-enforced-feature-entitlements.md)).
- The lecturer's beta preference is stored in the database (`User.betaEnabled`), not in GrowthBook.
- Current behavior is described in [Feature flags](../feature-flags.md).

## Context

Klicker used `User.publicPreview` and `User.privatePreview` as simple switches in the database. Each rollout needed a database change, and rules per environment or percentage were not possible. GrowthBook already ran in the same cluster.

The same flags must work in browsers and in backend requests that run in parallel. A browser cannot reach an address inside the cluster, and a management key must never reach a browser.

## Decision

- **Browser:** apps use GrowthBook's public HTTPS endpoint. They mount the shared React provider only when the user is known, and only if the app uses a flag.
- **Services:** one `GrowthBookClient` per process uses the internal endpoint. Every check passes the attributes of its own request, so parallel users cannot affect each other.
- **Attributes:** the Klicker ID, the actor type and the role. Each adapter adds the environment.
- **Failures:** missing configuration, an invalid environment or an unknown flag means `false`.
- **Authorization:** a flag can restrict access further, but it never replaces login, role, login scope, ownership or account approval ([ADR 0038](./0038-backend-enforced-feature-entitlements.md)).

### Beta preference (added 2026-09-06)

- `User.betaEnabled` (default `true`) is the lecturer's own choice and lives in the database. The backend reads it for each request and passes it to the `ai-beta` flag. The rule requires `betaEnabled` and `catalyst`. If the preference is off or cannot be read, the result is `false`.
- Joining the beta uses no GrowthBook group, management API or additional flag.
- Only `FULL_ACCESS` and `ACCOUNT_OWNER` sessions can change it. Opting in needs Catalyst, and opting out does not.
- `User.aiFeaturesEnabled` (default `false`) remains the only account approval for knowledge bases, generation, chatbots and model usage. Neither the preference nor `ai-beta` grants it. See [ADR 0020](./0020-two-tier-chatbot-approval.md) and [ADR 0056](./0056-lecturer-ai-access-by-feature.md).

The old preview fields stay valid until everything that reads them has moved. Deleting them is a separate decision.

## Considered options

- **Only database fields:** simple, but without percentages or rules per environment.
- **All browser decisions through the backend:** hides the rules, but adds an API, caching and another request. Useful only for sensitive decisions.
- **Separate flag lists for frontend and backend:** keys and defaults would drift apart.
- **GrowthBook remote evaluation for all flags:** hides rules and attributes, but adds infrastructure and delay. It remains the option for a sensitive flag.

## Consequences

- The cluster needs a public endpoint with CORS in addition to the internal one.
- Flag definitions and rules are visible in browser traffic. Never use sensitive attributes in them.
- A browser loads the flags once. A change is visible after a reload.
- A new flag needs a typed default and tests. Its rollout rules are changed in GrowthBook without a release.
