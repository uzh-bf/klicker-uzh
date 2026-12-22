---
type: Decision Record
title: 'Two-tier approval: account AI capability plus per-chatbot publication'
---

# 20. Two-tier approval: account AI capability plus per-chatbot publication

## Status

Accepted. The budget-control and pilot-cutover portions are superseded by
[ADR 0041](./0041-chatbot-trusted-pilot-boundary.md); account authorization,
publication approval, and usage-class semantics remain in force.

Preapproval chatbot creation is superseded by
[ADR 0056](./0056-lecturer-ai-access-by-feature.md): creating a chatbot now
requires `aiFeaturesEnabled`.

Lecturer setup editing after publication is superseded by
[ADR 0043](./0043-review-chatbot-revisions-before-activation.md). Its saved
revision and approval contract leaves unrelated runtime dependencies unchanged.

## Context

The tutoring chatbot is billable, so uncontrolled go-live is not acceptable; at
the same time, a per-change approval queue would make the operating team the
bottleneck for every configuration tweak and kill the beta feedback loop.

## Decision

Approval is two-tier and both tiers are account- or artifact-level, never
per-edit:

1. **Account AI approval**: `User.aiFeaturesEnabled`, default `false`, is the
   sole account-level approval gate for chatbot publication and model usage.
   Operations enables it after approving the account and cost center. The gate
   covers both base and advanced model usage; it is not split by model or model
   class, and it remains authoritative when account-budget enforcement is
   disabled. Beta preference and the `ai-beta` rollout never grant this
   approval. Chatbot authoring remains separately restricted by the
   server-evaluated `ai-beta` rollout, Catalyst, existing login-scope and
   ownership checks, as recorded in
   [ADR 0008 — shared feature flags](./0008-use-growthbook-for-feature-flags.md).
   An eligible lecturer may create and configure chatbots when authoring is
   allowed, but publication and model usage still require
   `aiFeaturesEnabled`.
2. **Per-chatbot publication**: each chatbot is created and configured
   self-service in a non-published state. In Phase 0, the owning lecturer can
   manage and configure it, but no use or preview path exists. A later
   owner-authenticated test chat may exercise an unpublished bot without making
   it participant-reachable. Going live requires an in-app publication request
   on the bot
   (use case, expected student count, proposed participant usage-credit
   configuration) that the team approves or rejects with a comment. This
   legacy per-chatbot allowance is separate from, and does not approve, the
   account-wide base and advanced usage budgets.

In the original design, configuration edits were free within the account
authorization and lecturer-defined budgets, and applied immediately. The
trusted-pilot boundary in [ADR 0041](./0041-chatbot-trusted-pilot-boundary.md)
supersedes that budget write ownership: operations manages the configured
limits through an `ADMIN`-only mutation with an explicit owner, while account
owners retain read-only visibility. Model selection does not require a new
approval while the account authorization is valid. Publication approval
remains a separate lifecycle decision; it does not serve as a usage funding or
per-model approval.

Usage is tracked in two explicit model classes. Registry entries are classified
as `BASE` or `ADVANCED`. GPT-6 Luna (`gpt-6-luna`, which replaced
`gpt-5.6-luna` on 2026-09-29) is the required `BASE` model and the
participant-credit fallback. `Auto` is also `BASE` since the 2026-09-28
amendment below; every other current registry entry is `ADVANCED`. Exhausting participant credits intentionally replaces
the selected entry with Luna and therefore meters that effective turn as
`BASE`, independently of the chatbot allow-list. Account-budget exhaustion
remains class-specific and never switches classes. Provider-level LiteLLM
fallbacks remain separate: they do not change the selected registry entry or
its usage class.

Registry costs use Azure Global Standard short-context USD prices per one
million input and output tokens, verified on 2026-08-24. The registry cannot
represent cached-input, cache-write, or long-context rates. `Auto` therefore
uses the accepted rounded accounting rate of 1 input / 5 output, based on the
observed 90% Luna and 10% Sol generation mix whose exact weighted rate is 0.68
input / 4.08 output. Classifier and embedding overhead are not represented.

Amendment, 2026-09-28: Luna and Sol became cheap enough that `Auto` is
reclassified as `BASE`, and GPT-6 Luna joins GPT-5.6 Luna as a `BASE` model and
becomes the deployed automatic primary. GPT-5.6 Luna stays the only
participant-credit fallback. Directly selected Sol models (GPT-6 Sol and
GPT-5.6 Sol) remain `ADVANCED`. GPT-4.1, GPT-5.1, GPT-5.4 and GPT-5.5 are
retired from the deployed registries. `Auto` keeps its 1 input / 5 output
accounting rate, although its tiers now route to GPT-6 Luna and GPT-6 Sol.

Amendment, 2026-10-03: migration `20260929120000_chat_gpt6_base_model` moves
the participant-credit fallback from GPT-5.6 Luna to GPT-6 Luna and retires
GPT-5.6 Luna from the deployed registries. GPT-6 Luna is therefore both the
automatic primary and the only fallback. GPT-6.1 Sol joins as an `ADVANCED`
model, and staging `Auto` routes through `auto-router-v2`.

Amendment, 2026-10-13: the `ADVANCED` class needs the account's advanced
subscription tier (`User.aiSubscriptionTier`) in addition to AI approval and a
non-blank cost center. The tier is the grant; the cost center stays required
because advanced usage is billed to it. Setting a cost center through the
`ADMIN`-only mutation grants the advanced tier and clearing it returns the
account to base, unless the same call names a tier. Migration
`20261013120000_ai_tier_from_cost_center` grants the tier to every account that
already had a cost center. `Auto` deliberately stays `BASE`: it is the
sanctioned way for base-tier accounts to reach some Sol through routing, while
directly selected Sol models need the advanced tier. Saving a chatbot revision
rejects a newly added advanced model unless the owner has the advanced tier and
a cost center, and Manage disables such models in the model picker. Models a
chatbot already allows stay saveable so an owner can remove them. AI access is
checked at publication, so drafts can still be prepared without it.

The original design assigned one account-wide monthly budget per class to the
lecturer. ADR 0041 supersedes that write ownership for the trusted pilot:
operations manages each configured limit, which persists until an authorized
`ADMIN` changes it; only the used-credit counter resets at the Europe/Zurich
month boundary. The lecturer-facing UI shows exactly two read-only lanes —
**base model usage** and **advanced model usage** — with the configured budget,
used credits, remaining credits, and reset date. The teaching center
contributes a limited, internal amount toward base usage, but the contribution
and its settlement are never shown. Advanced usage receives no teaching-center
contribution. Base usage above the hidden contribution remains base usage and
may consume the authorized paid budget.

The MVP performs an availability pre-check and charges reliable provider usage
after generation with atomic counters. Bounded final-turn and concurrent
overruns are accepted; strict reservations, an immutable ledger, automated
refunds, and invoice generation are deferred. Missing reliable provider usage
is not charged, and manual corrections remain available. Existing participant
usage credits remain a separate legacy allowance and cannot cause cross-class
fallbacks. At migration cutover, new account counters start at zero; historical
messages and participant credits remain legacy analytics.

Token provisioning and validation are outside this approval contract and belong
to the v3-ai workflow.

## Consequences

- The team reviews each publication request before the bot meets students, at
  the moment its real configuration and stated use case are visible together.
  A rejected resubmission receives a new review.
- Post-publication edits to non-gated knobs (knowledge, standard-mode fields,
  and model choices within the account authorization) take effect
  without another approval; this bounded risk is accepted.
- Both registry consumers reject configurations that do not make GPT-6 Luna
  a `BASE` model and the participant-credit fallback. CI pins registry
  class, fallback, and accounting-rate parity across built-in, staging, and
  production declarations.
- Base and advanced budgets are visible as separate usage lanes, while the
  teaching center's base contribution and internal settlement remain hidden.
- Class-specific account-budget exhaustion does not disable the other class or
  trigger a cross-class switch. Zero participant credits are the deliberate
  exception: the effective turn uses and is metered as base Luna. Participant
  clients never receive cost-center or funding details.
- Draft-config machinery for live bots is deliberately deferred until editing
  live bots proves painful.
