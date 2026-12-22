---
type: Decision Record
title: 'Retrieval availability is per mode, and attaching a knowledge base reconciles the mode rows'
description: Each chat mode has its own document-search binding, and approved custom modes inherit one.
---

# 50. Retrieval availability is per mode, and attaching a knowledge base reconciles the mode rows

## Key points

- A mode without a knowledge base stays available and answers without sources. A mode whose required binding is broken fails with `503`.
- Attaching a knowledge base writes rows only for Tutor and Explainer. Approved custom modes inherit them at request time.
- All enabled `KB` rows of a chatbot must name the same server and the same knowledge base.
- Lecturers see only the term "knowledge base". `Chatbot.mcpConfigurations` is deprecated and always returns an empty list.

## Status

Accepted. Replaces the rule in [ADR 0021](./0021-templated-standard-modes-reviewed-custom-modes.md) that hid modes without a required MCP binding.

## Context

Before this change, one required document search made the server hide **every** mode without its own. Attaching a knowledge base created bindings only for Tutor and Explainer. A chatbot with only custom modes therefore had no available mode after a knowledge base was attached, and students could not use it. Old rows could also keep a binding active for a mode that no longer existed.

## Decision

**Availability**

- One mode's binding never hides another mode.
- A mode without a binding answers without sources. This includes Quizzer.
- A mode whose required binding is not available fails with `503 REQUIRED_MCP_UNAVAILABLE`.
- Unsupported and disabled modes are rejected before any work starts.

**Which search a mode uses**

- An enabled binding of the mode itself has priority.
- Otherwise, an approved custom mode inherits the required `doc_query` binding of Tutor or Explainer. A mode that is approved later therefore works at once.
- All enabled `KB` rows of a chatbot must agree on the server and the set of knowledge bases, and the selected mode must match them exactly.

**Attaching a knowledge base**

- It writes the required rows for Tutor and Explainer.
- It points existing enabled rows of approved custom modes and Quizzer to the new knowledge base. It never creates such rows and never enables a disabled one.
- It disables `KB` rows of all other modes. The approved `customModeConfig` decides, never the old `systemPrompts` or a pending revision.
- A test compares the list of standard modes with the prompt registry.

**What lecturers see**

- Only "knowledge base". `Chatbot.mcpConfigurations` is deprecated and returns an empty list.

## Considered options

- **Keep hiding modes for the whole chatbot:** simple, but it caused the failure above.
- **Store one row per custom mode:** the earlier design. It followed the old prompt list, and a mode approved later had no sources until somebody attached the knowledge base again.
- **Remove the deprecated field at once:** cleaner, but it would break clients that still read it.

## Consequences

- A broken binding shows as an error and no longer as a missing mode.
- Update this record before you bring back a requirement for the whole chatbot, or before you remove or refill `mcpConfigurations`.

Related: [ADR 0019](./0019-chatbot-config-postgresql-authoritative.md) on where the configuration is stored.
