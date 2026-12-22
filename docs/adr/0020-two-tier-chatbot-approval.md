---
type: Decision Record
title: 'Two-tier approval: account AI capability plus per-chatbot publication'
description: Chatbots need an approved account and an approved publication, and usage is counted as base or advanced.
---

# 20. Two-tier approval: account AI capability plus per-chatbot publication

## Status

Accepted. Later records replace parts of it, and the text below already describes the result:

- [ADR 0041](./0041-chatbot-trusted-pilot-boundary.md): administrators set the budgets, not lecturers.
- [ADR 0043](./0043-review-chatbot-revisions-before-activation.md): edits to a published chatbot need approval.
- [ADR 0056](./0056-lecturer-ai-access-by-feature.md): creating a chatbot already needs the account approval, and UZH accounts get it automatically.

## Key points

- Two approvals are needed: the account (`User.aiFeaturesEnabled`) and the publication of each chatbot. Neither replaces the other.
- The account approval covers all models. The beta preference and the `ai-beta` rollout never grant it.
- Usage is counted in two classes. `BASE` models are open to approved accounts. `ADVANCED` models also need the advanced subscription tier **and** a cost center.
- GPT-6 Luna is the required `BASE` model and the only fallback for students without credits. `Auto` is `BASE` too.
- An exhausted account budget blocks its own class and never switches to the other.
- Current behavior is described in [Chat models and credits](../chat-models-and-credits.md).

## Context

The chatbot costs money, so nobody should publish one without control. At the same time, an approval for every small change would make the operating team a bottleneck and slow down feedback in the beta.

## Decision

**1. Account approval.** `User.aiFeaturesEnabled` is the only account-level approval for chatbots and model usage. It is `false` by default and applies even when budget enforcement is off. Authoring additionally needs Catalyst, `ai-beta`, a sufficient login scope and ownership.

**2. Publication approval.** The owner prepares a chatbot in a non-published state. Going live needs a request with the use case, the expected number of students and the proposed participant credits. The team approves it or rejects it with a comment. This approval grants no usage budget and does not approve individual models.

**Usage classes.** Every registry entry is `BASE` or `ADVANCED`.

- A student without credits gets GPT-6 Luna, and the turn counts as `BASE`, whatever the chatbot allows.
- LiteLLM's own provider fallbacks do not change the selected entry or its class.
- Setting a cost center grants the advanced tier, and clearing it removes the tier, unless the administrator names a tier in the same call.
- A chatbot cannot newly add an advanced model without tier and cost center. Models it already allows stay saveable, so the owner can remove them.
- `Auto` stays `BASE` on purpose. It is the accepted way for base accounts to reach some advanced models through routing. It is charged at one blended rate.

**Budgets.** Administrators set a monthly limit per class. It stays until they change it, and only the used credits reset at the month boundary (Europe/Zurich). Lecturers see both classes with budget, usage, remaining credits and reset date, read-only. The teaching center contributes a limited internal amount to base usage. The UI never shows it.

**Accounting.** Klicker checks the balance before a turn and charges the reported usage afterwards. A last or parallel turn may exceed the limit slightly. Turns without reliable usage data are not charged. Reservations, refunds and invoices are not part of this decision.

## Consequences

- The team sees the real configuration and the use case together before students do.
- Both programs that read the registry reject one without GPT-6 Luna as `BASE` fallback. CI compares the built-in, staging and production registries.
- Students never see cost centers or funding.

## History of the model classes

| Date       | Change                                                                                                                                               |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-08-24 | GPT-5.6 Luna is the only `BASE` model. `Auto` and all others are `ADVANCED`                                                                          |
| 2026-09-28 | `Auto` and GPT-6 Luna become `BASE`. Directly selected Sol models stay `ADVANCED`. GPT-4.1, 5.1, 5.4 and 5.5 are retired                             |
| 2026-10-03 | GPT-6 Luna becomes the only fallback, and GPT-5.6 Luna is retired (migration `20260929120000_chat_gpt6_base_model`). GPT-6.1 Sol joins as `ADVANCED` |
| 2026-10-13 | `ADVANCED` needs the subscription tier in addition to the cost center (migration `20261013120000_ai_tier_from_cost_center`)                          |
