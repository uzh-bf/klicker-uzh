---
type: Solution
title: 'Streamed tool calls crashed when the provider started at index 1'
description: Keep the public AI SDK stream conversion path healthy when an upstream tool-call index starts at one.
module: chat
date: 2026-08-09
problem_type: runtime_error
severity: high
symptoms:
  - 'The Vorkurs chatbot failed on its first streamed response after MCP tool discovery.'
  - "The stream crashed with: TypeError: Cannot read properties of undefined (reading 'hasFinished')."
  - 'The failure occurred when the first streamed provider tool call used index 1.'
root_cause: 'The old @ai-sdk/provider-utils stream tracker stored tool calls in an index-addressed array and flushed a sparse entry as if it were a tracker object.'
tags:
  - ai-sdk
  - chatbot
  - streaming
  - tool-calls
  - provider-utils
  - sparse-index
---

# Streamed tool calls crashed when the provider started at index 1

## Key points

- **Symptom:** the first streamed answer fails with `Cannot read properties of undefined (reading 'hasFinished')`.
- **Cause:** older `@ai-sdk/provider-utils` versions stored tool calls by index and stumbled over the empty place at index 0.
- **Fix:** the AI SDK packages are upgraded together (`ai`, `@ai-sdk/openai`, `@ai-sdk/mcp`).
- `apps/chat/test/openai-chat-streaming.test.ts` protects this path. Run it first when you change streaming.
- The test does not replace a real first turn on staging.

## Problem

A chatbot with MCP tools failed on its first answer. The provider had sent its first tool call with index `1`. When the stream ended, the SDK read `hasFinished` from the missing entry `0`. The route's own stream handling was correct ([Chat platform](../../chat-platform.md)).

## Solution

The packages in `apps/chat/package.json` were moved to matching versions, whose shared `provider-utils` (5.0.21) contains the fix. Version 5.0.12 still failed.

The test uses the public functions `createOpenAI` and `streamText` with a prepared stream. The first tool call has index `1`, and its arguments are split over several chunks. The test expects a complete `tool-call` and a `finish` event. It needs no database, MCP server or key.

## Prevention

- Upgrade the AI SDK packages together, never one alone.
- Test through the public functions. A test of the internal tracker or a workaround in the route would miss the place that failed.
