---
type: Decision Record
title: 'Staged chatbot usage enforcement and trusted-pilot boundary'
description: Account usage enforcement is off by default, budgets are set by administrators, and limits are soft.
---

# 41. Staged chatbot usage enforcement and trusted-pilot boundary

## Status

Accepted. Replaces the budget and pilot parts of [ADR 0020](./0020-two-tier-chatbot-approval.md). [ADR 0043](./0043-review-chatbot-revisions-before-activation.md) replaces the rule that lecturers may change a published chatbot without approval.

## Key points

- Enforcing account budgets and tracking turn attempts are two separate switches, both off by default. Each is turned on per environment as its own step.
- Only administrators set budgets, for a named account. Lecturers can read their usage.
- Budgets are soft. Nothing is reserved, so a running turn may exceed them.
- One normal turn is claimed once and charged once, together with the student's credits.
- An invalid model registry stops both services at startup. There is no silent fallback.
- Finished code does not authorize a live rollout. The steps are in [Account usage activation](../chat-models-and-credits.md#account-usage-activation).

## Context

Klicker could already measure usage per account, but the first pilot still needed supervision by the operating team. A lecturer's settings page must not become an uncontrolled way to spend money. Chat and GraphQL share the model registry, so both must reject a broken one and apply the same limits.

## Decision

**Access.** `User.aiFeaturesEnabled` is the only account approval for publishing and model usage, and it is checked even when enforcement is off. The beta preference and `ai-beta` control authoring and never grant it.

**Turn attempts.** Before the provider is called, chat writes a hidden `IN_PROGRESS` message. A lock per thread and parent message prevents two normal requests from starting two attempts. History shows only completed messages. Failed and empty attempts are removed and not charged. When a student explicitly asks for a new answer, that is a new turn and is charged.

**Order of the rollout.** First, all chat pods must run a version that reads only completed messages. Only then may attempt tracking be switched on, because it can leave `IN_PROGRESS` or `FAILED` rows. From then on, never roll back to an older version.

**Budgets.** The mutation needs the `ADMIN` role and an explicit owner. Klicker checks the balance before a turn and records the reported usage afterwards. Manage shows estimated usage, remaining credits and the reset date, without funding or provider details.

**Registry.** Both services parse the built-in and the supplied registry with the same rules. Every entry has a `maxOutputTokens` between 1 and 4096. Invalid JSON is an error.

**Defaults.** New chatbots start with one fixed model, GPT-6 Luna, and without model selection for students. If a registry does not contain it, the single valid `Auto` entry is used. Existing chatbots are not changed. `saveChatbotRevision` is the only way to save the model policy.

**Manage** shows the status of every chatbot, and a student link only for published ones.

**Outside this decision:** choosing the pilot group, hard limits at the provider, secrets, activation, deployment and live tests need their own approval. Token provisioning is a separate workflow.

## Consequences

- The operating team keeps one controlled place for budgets.
- Reservations, a permanent ledger, refunds, invoices and exact costs of routed models are left for later.
- A wrong registry change can keep a service from starting. Validate it before the deployment, and roll back to the last valid one.
