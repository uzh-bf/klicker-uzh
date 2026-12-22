---
type: Solution
title: 'Chat turns were charged twice when requests used different IDs'
description: Make one normal user turn claimable once while preserving intentional reload branches.
module: chat
date: 2026-09-01
problem_type: data
severity: high
symptoms:
  - 'Concurrent requests for one user turn could both reach the model provider.'
  - 'Different client-generated assistant IDs bypassed ID-only duplicate protection.'
  - 'Both completed answers could increment account usage for the same turn.'
root_cause: 'Writer-off claims created no durable marker, and finalization deduplicated only the client assistant message ID.'
tags:
  - chat
  - account-usage
  - idempotency
  - concurrency
  - postgres
---

# Chat turns were charged twice when requests used different IDs

## Key points

- **Symptom:** two overlapping requests for one user message both reach the model, and both are charged.
- **Cause:** duplicates were detected only by the assistant message ID, and the client creates a new one for each request.
- **Fix:** `claimChatTurn` writes a hidden marker before the model is called. Only one normal request per user message can claim it.
- A deliberate reload is a new branch and is charged again.
- Every reader of chat history must filter on `lifecycleStatus: 'COMPLETED'`.

## Problem

The first version validated the thread and called the provider without recording a claim. Two requests for the same message with different assistant IDs produced two answers and two charges. Participants saw two answers and no error.

These approaches do not work:

- **The assistant ID as the only key:** it is different on every request by design.
- **A unique `parentId`:** reloads and edits create sibling answers on purpose.
- **A lock in memory:** it does not cover several chat instances or a restart.

## Solution

`claimChatTurn` creates an `IN_PROGRESS` assistant message. A PostgreSQL advisory lock on the thread and the parent message puts normal claims in sequence. A completed or running sibling blocks a second attempt. Failed and empty attempts remove their marker.

`finalizeChatTurn` completes the message, charges the account and debits the participant's credits in **one transaction**. If the debit fails, nothing is stored. A second finalization returns the stored amount and charges nothing.

In the later rollout stage (R2), attempt tokens also protect against late callbacks: a new attempt invalidates the token of the failed one. `useThreadManagement.onReload` explicitly asks for a new branch. No migration was needed.

## Prevention

- Before you switch on attempt tracking, prove that every chat pod reads only completed messages ([rollout order](../../adr/0041-chatbot-trusted-pilot-boundary.md)).
- Keep the PostgreSQL tests for parallel claims, repeated finalization, failed retries, late callbacks, empty answers, reloads and the single debit.
- Do not replace the claim with a uniqueness rule on the parent.
