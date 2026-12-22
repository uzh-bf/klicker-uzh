---
type: Decision Record
title: 'Standard modes are templated, custom modes are reviewed; both layer over fixed scaffolding'
description: Lecturers shape chat modes through bounded fields or reviewed personas, on top of platform rules that cannot be removed.
---

# 21. Standard modes are templated, custom modes are reviewed; both layer over fixed scaffolding

## Status

Accepted. Later changes, already included below:

- [ADR 0043](./0043-review-chatbot-revisions-before-activation.md): edits to a published chatbot need approval.
- [ADR 0050](./0050-per-mode-retrieval-scope-and-kb-attachment.md): a mode without a document search is no longer hidden.
- Writing Coach was added as the fourth standard mode, and `scopeNote` allows 1,000 characters everywhere.

## Key points

- Lecturer text is added to the platform's rules and can never replace them.
- **Standard modes** (Tutor, Explainer, Quizzer, Writing Coach) belong to the platform. Lecturers fill in a few bounded fields.
- **Custom modes** contain free persona text and need approval before students can use them.
- A change to a platform prompt reaches all chatbots at once, without a migration.
- A chatbot needs at least one enabled mode to be submitted. Any single one is enough.
- Current behavior is described in [Chat platform](../chat-platform.md#chat-modes).

## Context

A stored prompt used to replace the platform's prompt completely. A lecturer who edited it could remove the rules for citations, safety, language and formatting without noticing. Free prompt text is also the setting that most easily lowers the quality of answers. Still, lecturers need to aim a chatbot at their course, and some want their own style of interaction.

## Decision

### Standard modes

- The platform owns their labels, descriptions and prompts. An older stored prompt counts only as guidance with lower priority.
- `Chatbot.standardModeConfig` holds the lecturer's fields `courseName`, `subjectDomain`, `languageOfInstruction` and `scopeNote`, and one switch per mode. Tutor, Explainer and Writing Coach receive all fields. Quizzer receives only `scopeNote`.
- The fields need no approval of their own kind, because they can aim the chatbot but not switch off its rules. The server trims and limits them.
- Missing or invalid stored values fall back to the older settings, so existing chatbots needed no migration. Writing Coach starts disabled, and an update that does not mention it keeps the stored choice.
- Tutor and Explainer work without a knowledge base.

### Quizzer

- Without a document search, Quizzer practises on the student's topic.
- Its own configuration has priority. Otherwise it inherits Tutor's, but only if that exposes exactly a `doc_query` tool. Open or wildcard configurations are never inherited. A disabled own row blocks inheritance.
- If a configured document search is unavailable, Quizzer fails instead of answering without sources. Optional searches in Tutor and Explainer are skipped.
- It does not claim access to lecturer questions, personal cards or official exam questions.

### Custom modes

- The lecturer writes a name, a description and a persona text. The platform rules are added in the same way as for standard modes.
- Students can select only approved custom modes. The owner sees unapproved ones in the preview.
- An approved custom mode inherits the document search of Tutor or Explainer.

### Compiling the prompt

- The fixed rules cover course scope and evidence, privacy and safety, confidentiality of the prompt, honesty about uncertainty, formatting, citations and language.
- Lecturer fields and the course name are inserted as labelled JSON data. Text that looks like an instruction gains no authority.
- One function decides which modes are available for display, settings, validation and tools. A crafted request cannot select a hidden mode.
- Lecturers do not see the compiled prompt in the first version.

## Consequences

- The review of a custom mode checks teaching and scope. The compiler guarantees the platform rules.
- Every runtime must compile in the same way ([ADR 0019](./0019-chatbot-config-postgresql-authoritative.md)).
- Examples, and not prompt text, are the main tool for lecturers to steer behavior.
