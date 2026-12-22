---
type: Feature Flags
title: Feature Flags
description: Who can use which lecturer AI feature, how GrowthBook flags fail, how to add a flag, and how to diagnose a missing feature.
timestamp: '2026-12-22'
tags:
  - architecture
  - frontend
  - backend
---

# Feature Flags

**A flag can hide or deny, but it never grants access.** The backend checks role, scope and object permissions in addition, and a browser evaluation is only presentation ([ADR 0038](./adr/0038-backend-enforced-feature-entitlements.md)). Every flag falls back to `false`.

`@klicker-uzh/feature-flags` wraps GrowthBook. All keys are in `packages/feature-flags/src/contracts.ts:FEATURE_FLAG_DEFAULTS`. Targeting rules live in GrowthBook, not in this repository.

## Key points

- Lecturer AI features combine four conditions: Catalyst, the lecturer's beta preference with `ai-beta`, the account approval, and for question generation its own flag.
- When GrowthBook has no answer, the flag is `false`. The UI shows AI features as temporarily unavailable.
- Switching off a flag takes up to two minutes. The database settings work at once.
- Create a new flag in GrowthBook before you deploy the code that reads it.
- Show or hide features by flag alone, never in combination with a count.

## Who can use lecturer AI features

| Feature                           | Catalyst | Beta preference + `ai-beta` | Account approval `aiFeaturesEnabled` | `question-generation` |
| --------------------------------- | :------: | :-------------------------: | :----------------------------------: | :-------------------: |
| Manage assistant                  |    ✓     |              ✓              |                                      |                       |
| Saving or withdrawing a chatbot   |    ✓     |              ✓              |                                      |                       |
| Creating or publishing a chatbot  |    ✓     |              ✓              |                  ✓                   |                       |
| Knowledge bases                   |    ✓     |              ✓              |                  ✓                   |                       |
| Question and flashcard generation |    ✓     |              ✓              |                  ✓                   |           ✓           |

For knowledge bases and generation, Catalyst is enforced only through the `ai-beta` rule. The rationale is in [ADR 0056](./adr/0056-lecturer-ai-access-by-feature.md). Three settings are easy to confuse:

- **`User.betaEnabled`** is the lecturer's own preference. It defaults to `true` and is stored in the database, not in GrowthBook. Opting in needs Catalyst; opting out does not.
- **`ai-beta`** is the rollout. Its rule must require `betaEnabled: true`, `catalyst: true` and `actorType: user`.
- **`User.aiFeaturesEnabled`** is the account approval. It is set when a UZH account is created (`isUzhAffiliated`), and administrators can change it.

Chatbot authoring also needs a `FULL_ACCESS` or `ACCOUNT_OWNER` login. Students' access to published chatbots depends on none of this.

## Active flags

| Key                           | Controls                                           | When off                                                                |
| ----------------------------- | -------------------------------------------------- | ----------------------------------------------------------------------- |
| `ai-beta`                     | Lecturer AI features, graph-assisted search        | Navigation is hidden and operations are denied                          |
| `question-generation`         | Question and flashcard generation                  | Entry points are hidden and the API denies                              |
| `learning-analytics`          | Analytics pages and data                           | Controls stay visible but disabled, with an explanation; the API denies |
| `chatbot-response-examples`   | Reviewing response examples                        | The review is hidden; chat keeps using approved examples                |
| `chatbot-long-custom-prompts` | Persona length above 10,000 characters             | New or changed text is capped; stored longer text keeps working         |
| `interactive-explanations`    | Explanations setting per chatbot and the chat tool | The setting is hidden and chat does not offer the tool                  |

The switch between simple and advanced chatbot settings is **not** a flag. It is a display preference in local storage.

### AI capability states

The backend reports one of three states, and the UI must not treat them alike:

| State                    | Meaning                                             | UI                                      | GraphQL error                        |
| ------------------------ | --------------------------------------------------- | --------------------------------------- | ------------------------------------ |
| `enabled`                | Database settings and `ai-beta` allow it            | Available                               |                                      |
| `disabled`               | A database setting is off, or GrowthBook says no    | Hidden                                  | `AI_BETA_ACCESS_REQUIRED`            |
| `temporarilyUnavailable` | The settings allow it, but GrowthBook has no answer | Visible but disabled; retries by itself | `AI_FEATURE_TEMPORARILY_UNAVAILABLE` |

The chat app's Manage routes return `403` or `503` with `Retry-After` for the same cases.

Database settings are read on every request, so switching them off works immediately, even during a GrowthBook outage.

### Knowledge-base admission controls

`ai-beta` alone decides whether an actor may **start** ingestion, a graph build, subject selection or question focus. Denials keep the codes `KB_INGESTION_DISABLED`, `KB_GRAPH_DISABLED`, `KB_GRAPH_DOMAIN_CAPABILITY_DISABLED` and `CONFIGURATION_INVALID`. Accepted work, reading and deletion continue.

The deployment switches of the general worker work independently of any flag; see [Knowledge bases](./knowledge-bases.md#switches-and-settings).

## Failure behavior

- Missing or invalid configuration makes no request and evaluates every flag as `false`. This includes an unknown environment name.
- The backend refreshes every 30 seconds (`GROWTHBOOK_REFRESH_INTERVAL_MS`) and stops trusting a payload after 120 seconds. **A flag is therefore not an instant kill switch.**
- `ai-beta` has a longer grace period of 15 minutes, only for an actor whom the same process already allowed with the current payload. Do not extend it to other flags.
- Only the exact boolean `true` counts.
- When browser and backend disagree, a backend `false` always wins.

## Configuration

Browsers and servers use different endpoints and keys:

| Where   | Variables                                                              | Source                                                                              |
| ------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Browser | `NEXT_PUBLIC_GROWTHBOOK_API_HOST`, `NEXT_PUBLIC_GROWTHBOOK_CLIENT_KEY` | GitHub Actions **variables** with the suffix `_STG` or `_PRD`, built into the image |
| Server  | `GROWTHBOOK_API_HOST`, `GROWTHBOOK_CLIENT_KEY`, `GROWTHBOOK_ENV`       | The external secret `<chart-fullname>-secret-growthbook`                            |

- The server host must use HTTPS. Restart the pods after changing the secret, including chat.
- `NODE_ENV` cannot distinguish staging from production. Always set `GROWTHBOOK_ENV`.
- The optional management secret (`GROWTHBOOK_MANAGEMENT_*`) is not used for evaluation. Never pass it to a client or a frontend.
- Attributes are visible in the browser. Use the stable user ID and never an email address.
- The devcontainer serves development flags from the local backend. `FEATURE_FLAGS_FORCED_ON` works only in development and test.

## Adding a flag

1. Add the key with the value `false` to `FEATURE_FLAG_DEFAULTS` and update the contract test.
2. Create the feature in every GrowthBook environment **before** you deploy the code. Use a default of `true` there if it must stay available for everyone.
3. In the browser, use `useFeatureFlag` below the app's `FeatureFlagProvider`, and set `attributesReady` only once the identity is known.
4. In the backend, call `requireFeatureFlagAccess` or `isFeatureFlagEnabled` (`packages/graphql/src/lib/featureFlags.ts`) in the service, after authorization and before reading data.
5. Register new environment variables in `turbo.json`.
6. Test the fallback, enabled and disabled cases, and add the flag to the table above.

Never combine a flag with a data-dependent count, or the first item can never be created.

## Diagnosing a missing AI feature

1. `Unauthorized` means an expired login, not a flag problem.
2. For `disabled`, check `betaEnabled`, `aiFeaturesEnabled`, Catalyst and the login scope against the table at the top.
3. For `temporarilyUnavailable`, check the backend's startup status (`configured`, `healthy`) and the `[feature-flags] payload availability` log lines. Then check the endpoint, the environment and that `ai-beta` exists as a boolean. Never print keys or payloads.

Replicas and services decide on their own, so GraphQL and chat can disagree for a while during an outage.
