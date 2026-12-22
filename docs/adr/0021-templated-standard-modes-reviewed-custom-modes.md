---
type: Decision Record
title: 'Standard modes are templated, custom modes are reviewed; both layer over fixed scaffolding'
---

# 21. Standard modes are templated, custom modes are reviewed; both layer over fixed scaffolding

## Status

Accepted

Lecturer setup editing after publication is superseded by
[ADR 0043](./0043-review-chatbot-revisions-before-activation.md). Its saved
revision and approval contract leaves unrelated runtime dependencies unchanged.

The required-MCP visibility rule below is superseded by
[ADR 0050](./0050-per-mode-retrieval-scope-and-kb-attachment.md), which makes
availability per mode and resolves retrieval scope for the selected mode.

Writing Coach amends the mode and context clauses below: `writing-coach` is a
fourth platform standard mode and starts disabled. A draft may have no modes. Submission and approval require at least one mode
that participants can select, including Quizzer alone or a reviewed custom mode.
Historical configurations without `writingCoachEnabled` keep it disabled, while
an older update that omits the flag preserves an explicit stored choice. Writing
Coach receives the same full typed lecturer context as Tutor and Explainer.
Manage and the server now share the 1,000-character `scopeNote` limit, replacing
the earlier 200-character authoring limit. These rules supersede the three-mode,
Tutor-or-Explainer and shorter authoring-limit statements below.

## Context

Historically a chatbot's `systemPrompts[mode].prompt` fully replaced the
built-in default prompt, so exposing prompt editing to lecturers could silently
drop the platform scaffolding (mode behavior, citation and source grounding,
safety, language, and output formatting). Raw prompt access is also the knob
most likely to degrade answer quality and the main liability surface, yet
lecturers legitimately need to aim a bot at their course and, in advanced
cases, define their own interaction styles.

## Decision

Prompt influence is two-tier, and prompt compilation is layered, not
replacing:

- **Standard modes** (`tutor`, `explainer`, `quizzer`) are maintained by the
  platform and compose additively with stored modes. A stored standard-mode
  prompt is delimited lower-priority lecturer guidance; it cannot replace the
  platform mode contract. A missing entry uses only the platform contract. The
  platform owns standard-mode labels and descriptions. A stored
  `enabled: false` explicitly opts a chatbot out of one mode without a schema
  migration.
- Tutor and Explainer also accept the bounded lecturer-owned fields `courseName`,
  `subjectDomain`, `languageOfInstruction`, and `scopeNote`, plus explicit
  `tutorEnabled`, `explainerEnabled`, and `quizzerEnabled` flags, in the nullable
  typed `Chatbot.standardModeConfig` value. A valid mutation value requires all
  three flags. A lecturer can explicitly turn off every standard mode. Tutor and Explainer do not require a knowledge base. Missing
  or malformed persisted values derive all three flags from legacy opt-outs and
  defaults, while a valid pre-flag value with only Tutor and Explainer flags
  derives Quizzer from its legacy opt-out/default. This keeps existing rows
  compatible without a backfill. The owner-only replacement mutation trims and
  bounds the fields, and the Manage owner projection returns only the combined
  effective settings, never raw `systemPrompts`.
- Tutor and Explainer are general standard candidates. Quizzer is independently
  configurable. Without a retrieval binding it offers topic-based practice. An exact Quizzer MCP configuration takes
  precedence per server. Otherwise Quizzer may inherit only a Tutor binding
  that exposes an exact `doc_query` tool or a required single-tool alias named
  `doc_query`; unrestricted and wildcard configurations are never inherited.
  A disabled exact Quizzer row blocks inheritance from that server. After MCP
  discovery, a Quizzer request fails closed with the existing required-tool
  response if a configured retrieval binding cannot supply its `doc_query` tool; optional retrieval outages keep
  their existing graceful-degradation behavior in Tutor and Explainer.
  Runtime scope checks reject conflicting stored bindings across modes, while
  authorizing the selected request from the effective configuration produced by
  this inheritance rule.
- The server may hide any mode that cannot satisfy the chatbot's required-MCP
  policy. The same effective-mode resolver drives participant presentation,
  settings data, request validation, and request-time MCP selection, so a
  hidden mode cannot be selected with a crafted request. **Superseded by
  [ADR 0050](./0050-per-mode-retrieval-scope-and-kb-attachment.md):** the
  resolver no longer hides an unbound mode, and retrieval scope is resolved for
  the selected mode.
- Lecturers may later edit a small set of constrained persona fields — course
  name, subject domain, language of instruction, optional scope note — that
  the server compiles into standard prompts. No approval is needed because
  these fields can only aim the bot, not disarm it. The Manage framing field
  limits newly entered or edited scope notes to 200 characters, while the
  persisted parser accepts up to 1000 characters so existing longer notes
  survive mode-only saves unchanged. The compiler gives Tutor and Explainer
  the complete typed persona; Quizzer receives only `scopeNote`.
- **Custom modes** let a lecturer author a name, description, and free persona
  text. That text is compiled as the persona section on top of the same
  scaffolding; publication of a new or edited custom mode requires team
  review (per ADR 0020). Participants can select only the modes the chatbot
  carries as approved configuration; a saved but unapproved mode stays visible
  in the owner preview. An approved custom mode inherits the required
  `doc_query` binding of Tutor or Explainer for the same server, retagged to
  the selected mode key (ADR 0050).
- In both tiers the platform scaffolding is non-removable: lecturer-authored
  content is layered onto it by the compile step. The scaffolding owns course
  scope and evidence, privacy and safety, non-disclosure, epistemic integrity,
  Markdown/mathematics/code formatting, conditional citations, and the final
  language contract.
- For Tutor and Explainer, the compiler places the normalized typed context
  after legacy guidance and before the platform mode contract. It serializes
  the context as one labelled JSON data value, so instruction-like field text
  cannot gain prompt authority. Server course identity and the final
  conversation-language policy remain authoritative.
- Every compiled prompt identifies the owning course with the server-sourced
  `Course.displayName`. The compiler serializes it as JSON inside a labelled
  data section, so course text is context and never an instruction.
- The raw compiled prompt is not displayed to lecturers in the first version.

## Consequences

- Custom-mode review checks pedagogy and scope, not whether scaffolding
  survived — the compile step guarantees that.
- The compile step becomes the contract every runtime must honor (ADR 0019).
- Few-shot examples, not prompt text, are the primary self-service steering
  lever for behavior.
- Existing chatbots receive changed platform contracts automatically without a
  data migration. Stored standard-mode text remains lower-priority guidance;
  only an explicit opt-out removes that mode. Stage 1
  Quizzer presents course-grounded, exam-style practice questions without
  implying access to lecturer-authored questions, personal practice cards, or
  an official exam question bank.
