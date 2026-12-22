---
type: Solution
title: 'Restart Chat before you evaluate a prompt change'
description: Restart Chat after a template edit and compare the logged prompt hash before you evaluate the change.
module: chat
date: 2026-09-09
problem_type: workflow
severity: medium
tags: [prompts, evaluation, local-runtime]
---

# Restart Chat before you evaluate a prompt change

## Key points

- Chat caches its prompt templates. Editing a `.hbs` file does not change a running server.
- Restart Chat, then compare the logged prompt hash with the prompt you expect.
- Results from before the restart do not count as evidence for the change.
- If the log entry is missing, the loaded prompt is unknown. A successful answer does not replace it.

## Context

Compiled templates are kept in memory, and some prompts, such as `DEFAULT_PROMPT`, are rendered when their module loads. During the work on Writing Coach, five requests ran after an edit but before a restart. They used the old prompt.

## Guidance

1. Undo temporary changes to the synthetic MCP bindings, because the startup checks them.
2. Restart Chat with the same profile and the same secret injection.
3. Send the request and read `systemPromptHash` and `systemPromptLength` from the `request.context` log entry.
4. Compile the prompt from the same configuration and tool names, and compare the start of its SHA-256 hash.

## Source

- [Template cache](../../../apps/chat/src/lib/server/promptTemplates.ts)
- [Prompts rendered at import](../../../apps/chat/src/lib/config/prompts.ts)
- [Request log](../../../apps/chat/src/app/api/chatbots/[chatbotId]/chat/route.ts)
