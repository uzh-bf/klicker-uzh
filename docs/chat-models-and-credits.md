---
type: Guide
title: Chat Models and Credits
description: The chat model registry, Auto routing, credit accounting, account usage switches, and model evaluation.
timestamp: '2026-12-22'
tags:
  - chat
  - ai
  - billing
  - evaluation
---

# Chat models and credits

**Klicker knows only one `auto` model. Which model answers is decided by LiteLLM, outside this repository.** The registry controls what students can select and what a turn costs. The router's tiers live in the external AI deployment, and the comment above `modelRegistry` in `deploy/env-uzh-*/values.yaml` is the only record here. Confirm against the deployment before you make a routing claim.

## Key points

- The model registry decides what students can select and what a turn costs. LiteLLM decides which model answers an `auto` request.
- GPT-6 Luna must stay in the registry as a `BASE` model, because it is the fallback for students without credits.
- Two limits are independent: participant credits lead to the fallback model, and an exhausted account budget rejects the turn.
- `finalizeChatTurn` is the only place that charges, once per completed turn.
- Turning on account usage enforcement needs a budget backfill first. A missing budget row loses a paid answer.
- Evaluate prompts and models with frozen inputs, a spend limit, and results kept outside Git.

## Model registry

`CHAT_MODEL_REGISTRY_JSON` comes from `chat.modelRegistry` and reaches both the chat and the backend pods. Each app also has a built-in default (`apps/chat/src/lib/server/chatModelRegistry.ts`, `packages/graphql/src/services/chatbots.ts`), and `apps/chat/test/modelRegistryParity.test.ts` checks the defaults and both deployed registries against each other.

Rules that have caused incidents:

- Every entry has a `usageClass`, `BASE` or `ADVANCED` ([ADR 0020](./adr/0020-two-tier-chatbot-approval.md)). An omitted class becomes `ADVANCED`.
- **GPT-6 Luna must exist as a `BASE` fallback model.** Both consumers reject a registry without it. `CHAT_FALLBACK_MODEL_ID` is still rendered but the chat runtime ignores it.
- `supportsImageAttachments` defaults to `false`. Leave it out and the attach button disappears.
- `supportsReasoning` shows the effort picker. `usesResponsesApi` selects the OpenAI Responses API, which is what streams reasoning summaries, and inherits `supportsReasoning` when omitted. `auto` sets only `usesResponsesApi`, because the routed tier owns the effort.
- Keep `CHAT_OPENAI_STORE_RESPONSES=true` for Azure. Without it, a tool step can fail with "item not found".
- `chat.assessmentOnlyModelIds` reserves models for the exam chat. The regular chat drops them, and a regular chatbot that names only such a model falls back to Luna. `auto` and the fallback cannot be reserved.
- Removing a model id needs a migration of the live and draft chatbot policies, or later edits fail registry validation. Historical messages keep the id that answered.
- Registry prices are list prices for input and output tokens. Cached input, long context, and the router's own classifier and embedding calls are not modelled. `auto` uses one blended rate.

New chatbots use one fixed GPT-6 Luna model. With participant choice, the lecturer selects models, and each reasoning model needs valid efforts. Chatbots with automatic selection use `CHAT_PRIMARY_MODEL_ID`, which is `auto` in both deployed environments.

## Auto routing

`auto` is a `BASE` model in the deployed registries and targets the LiteLLM alias `auto-router-v5`. The built-in local default still targets `auto-router-v2` and classifies it as `ADVANCED`, so local class behavior differs from production.

The local simulation in `util/litellm/config.yaml` defines `auto-router` and `auto-router-v2` with a classifier model and a semantic corpus. It is evidence for wiring only, never for production routing. Two local details matter:

- GPT-6 entries need `allowed_openai_params: ['reasoning_effort']`. Otherwise `drop_params` silently removes the effort.
- Classifier, embedding and answer requests all cross the upstream boundary, which adds latency and cost.

Upstream keys are injected at container start. A warm `devrouter ensure` does not replace them, so stop and restart the checkout after a change. See [OpenRouter local chat](./solutions/integration/openrouter-local-chat-runtime.md).

## Two separate limits

| Limit               | Belongs to                            | Stored in          | When it is used up                                                  |
| ------------------- | ------------------------------------- | ------------------ | ------------------------------------------------------------------- |
| Participant credits | One student in one chatbot            | `ChatUsageCredits` | The turn uses GPT-6 Luna as `BASE`, even if the allow-list omits it |
| Account usage       | One lecturer account, class and month | `ChatAccountUsage` | With enforcement on, that class returns `403`; there is no fallback |

Admission is a third, independent check. An account needs AI approval for `BASE`, and additionally the advanced tier and a cost center for `ADVANCED`. It applies whether or not enforcement is on.

`finalizeChatTurn` (`apps/chat/src/services/accountUsage.ts`) is the only place that charges. It completes the message, increments account usage and debits the participant in one transaction, so a duplicate completion cannot charge twice. Empty answers and turns without reliable usage data are not charged.

`claimChatTurn` first inserts a hidden placeholder message, serialized by an advisory lock per thread and parent. History shows only `COMPLETED` messages. The availability check is not a reservation, so concurrent turns can overrun the budget slightly ([ADR 0041](./adr/0041-chatbot-trusted-pilot-boundary.md)).

Conventions that are easy to break:

- Credits are Prisma `Decimal`. Never check them for truthiness ([Data and migrations](./data-and-migrations.md)).
- Usage months are calendar months in Europe/Zurich (`packages/util/src/chatUsage.ts`). The newest configured budget carries forward with zero usage.
- `getNextResetTime` returns `null` for `CreditResetPeriod.NONE`, meaning "never refills". Do not pass it to a date formatter.
- The credits footer is absent until the first successful load, and keeps the last balance when a refresh fails.
- Student-facing APIs never expose budgets, cost centers, or providers. Model descriptions come from `packages/i18n`, not from the registry.

## Account usage activation

Two switches default to off, and each is a separate cutover per environment:

- `chat.lifecycleWritersEnabled` (`CHAT_TURN_LIFECYCLE_WRITES_ENABLED`) adds an attempt ID to turn claims, so a failed attempt can be reclaimed.
- `chat.accountUsageEnforcementEnabled` (`CHAT_ACCOUNT_USAGE_ENFORCEMENT_ENABLED`) rejects a turn before the provider call when the class has no remaining budget (`CHAT_MODEL_UNAVAILABLE_BASE` or `_ADVANCED`).

With both off, usage of accounts with a configured budget is still recorded.

1. Run the base-budget backfill as a dry run, then apply it. It creates only missing rows for the current month and never changes a configured budget, so it is safe to repeat.

   ```bash
   pnpm --filter @klicker-uzh/prisma-data run script:qa src/scripts/2026-09-14_backfill_chat_base_budget.ts
   pnpm --filter @klicker-uzh/prisma-data run script:qa src/scripts/2026-09-14_backfill_chat_base_budget.ts --apply
   ```

   Use `script` locally and `script:prod` for production.

2. Check that entitled accounts have a positive `BASE` budget in `getChatAccountUsage`. Administrators set other amounts with `setChatAccountUsageBudgets`, which never touches used credits.
3. Set both switches to `true` in a separately reviewed values change, and confirm that the running pods carry both variables.
4. Send one participant turn. The class counter must increase, the answer must persist, and no `CHAT_MODEL_UNAVAILABLE_*` may appear.

Prove staging first. To roll back, set enforcement to `false`; no data repair is needed.

**One failure has no automatic recovery.** If the usage row is missing when a turn completes under enforcement, `finalizeChatTurn` throws after the provider was paid, and the answer is lost. Run the backfill for that account and ask the participant to send the message again. Avoid switching enforcement on during an active session.

## Evaluating prompts and models

Keep captures, grades and budgets in `project/_local/`, outside Git. Freeze corpus, rubric and prompts before the first call. A failed or incomplete run is never a pass. Judges and metrics live in the `klicker-uzh-catalyst` repository under `evaluation/`.

**One prompt change, local fixture:** `apps/chat/scripts/run-tutor-trajectories.mjs` replays a synthetic corpus against the local stack under a spend guard.

```sh
node apps/chat/scripts/run-tutor-trajectories.mjs \
  --corpus apps/chat/evaluation/trajectories/tutor-attribution-v2.json \
  --numeric apps/chat/evaluation/trajectories/tutor-attribution-v2-numeric.json \
  --output project/_local/tutor-baseline.jsonl --arm baseline --repeats 2 \
  --budget-file project/_local/tutor-budget.json
```

- It needs `KLICKER_EVAL_API_ORIGIN`, `KLICKER_EVAL_CHAT_ORIGIN`, `KLICKER_EVAL_PARTICIPANT_USERNAME` and `KLICKER_EVAL_PARTICIPANT_PASSWORD`. Trust the local CA with `NODE_EXTRA_CA_CERTS`.
- `--arm` only labels the output. Apply the arm's templates and restart chat yourself before each arm.
- Use a new output file per arm and one budget file for the whole experiment. Run arms one after the other.

### Comparing models on a deployed chat

Use `apps/chat/scripts/run-model-matrix.mjs` when a model or router exists only in the deployed gateway, or when the question is how models behave for students. It runs a corpus per model in fresh threads, and stops a case when another model than requested answers. A rerun with the same output file resumes.

1. Prepare a test chatbot on staging with model selection on and all compared models allowed, plus a synthetic participant with enough credits. Restore the settings afterwards.
2. Inject `KLICKER_MATRIX_PARTICIPANT_USERNAME` and `KLICKER_MATRIX_PARTICIPANT_PASSWORD` through `rs-infisical-operator`, and set `KLICKER_MATRIX_API_ORIGIN`, `KLICKER_MATRIX_CHAT_ORIGIN`, `KLICKER_MATRIX_ALLOWED_ORIGINS` (both origins) and `KLICKER_MATRIX_CHATBOT_ID`.

   ```sh
   node apps/chat/scripts/run-model-matrix.mjs \
     --corpus apps/chat/evaluation/tutor-task-support/corpus.json \
     --output project/_local/matrix.jsonl --repeats 3 \
     --models gpt-6-luna,gpt-6.2-sol,auto
   ```

3. Score the capture with `evaluation/scripts/model-matrix-report.mjs` in `klicker-uzh-catalyst`.

Fix a weakness in the shared prompt when several models show it. Avoid model-specific instructions, because Auto can change the model between turns of one thread. Results from staging and from the local fixture are not comparable, because staging retrieves real course material.
