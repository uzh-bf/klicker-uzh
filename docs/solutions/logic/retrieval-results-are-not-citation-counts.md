---
type: Solution
title: 'Found material can exist without a citation card'
description: Read the retrieval status from the tool result, never from the filtered and capped citation cards.
module: chat
date: 2026-09-07
problem_type: logic
severity: medium
symptoms:
  - 'A retrieval badge reports no results beside an answer using retrieved material.'
root_cause: Retrieval status was inferred from filtered citation cards.
tags: [rag, citations, retrieval]
---

# Found material can exist without a citation card

## Key points

- **Symptom:** the badge says "no results" next to an answer that used retrieved material.
- **Cause:** the status was derived from the citation cards, which are filtered, deduplicated and capped.
- **Fix:** read the status from the tool result itself. Only an explicitly empty source list means "no results".
- Never add or remove sources in the citation sequence to correct a count. That shifts the numbers in stored messages.
- Neither a found passage nor a citation number proves that the passage supports the claim.

## Problem

Citations drop sources without usable metadata, merge duplicates and limit the list for the whole message. An unnamed passage therefore looked like an empty search.

## Solution

- [docQueryResult.ts](../../../apps/chat/src/lib/sources/docQueryResult.ts) interprets the result on its own and shows all returned groups. Groups that qualify are linked to their existing citation.
- **Links are separate from identity.** A public address can improve a link without changing the deduplication or the numbers. If it is missing, the link stays unavailable. Text from a passage is never used as a URL.
- **The preview is separate from the limit.** Both used to stop at 12, so a broad first search used up all citations, and a better second search got none. Now up to 99 sources get a number, and the preview still shows 12. Clicking a citation opens the hidden part first.
- **Evaluation uses the same code** for sources and numbering as the app. Comparing only by title loses pages and video positions. Such a reconstruction shows which citations existed, not what the model received.

The current rules are in [Sources and citations](../../chat-retrieval-and-sources.md#sources-and-citations).

## Prevention

Keep synthetic tests for unnamed passages, several tool calls, capped lists and reloads. Include a useful source beyond the preview, a refined second search, the last allowed number and the first one above it. These tests do not measure retrieval quality.
