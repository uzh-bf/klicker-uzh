---
type: Decision Record
title: 'What public KlickerUZH keeps when Catalyst is absent'
description: Defines per capability what a KlickerUZH installation can do without the private Catalyst services.
---

# 6. What public KlickerUZH keeps when Catalyst is absent

- **Status:** Accepted — 2026-08-16

## Key points

- The table below decides per capability what works without the private Catalyst services. A new capability needs its own row.
- Chat and practice cards work in a simple form, grading has a deterministic fallback, and analytics and content generation are absent.
- A private engine never touches the KlickerUZH database and knows nothing about the UI. The public API is the only connection.
- Two checks are separate: whether the user has the paid tier, and whether the services are deployed at all.
- Practice quizzes, microlearnings and group activities no longer need Catalyst ([ADR 0037](./0037-standard-activity-formats.md)).

## Context

"Catalyst" means two things. It is the paid tier (`catalystInstitutional` and `catalystIndividual` on `User`, checked through `asUserWithCatalyst`), and it is the private repository `uzh-bf/klicker-uzh-catalyst`. This record is about the private services.

The AI parts of KlickerUZH are moving to that repository: the Mastra tutoring engine, learning analytics, content generation, the knowledge graph and grading. Only adapters and simple versions stay public. That rule leaves room for argument in every pull request. With too little in public, no other institution can sensibly host KlickerUZH. With too much, nothing remains to protect.

The question is therefore narrow: **what does an institution get, per capability, if it runs only the public KlickerUZH?** There are three possible answers:

- **Stub:** the contract exists, and the capability is absent.
- **Degraded default:** a deterministic fallback that says openly that it can do less.
- **Working simple version:** useful on its own, with Catalyst as an upgrade.

## Decision

The answer is set per capability:

| Capability                   | Public version                         | What works without Catalyst                                                                                                                                                                 |
| ---------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tutoring and student chat    | **Working simple version**             | A working chatbot with system prompt and MCP client. It answers from the model's own knowledge. The document search and its content are private.                                            |
| Knowledge graph              | **Working control, stub construction** | The lecturer's workspace, the build request and the build status. Builds never complete, because the construction is private.                                                               |
| Learning analytics           | **Stub**                               | Nothing. Simplified numbers would look reliable without being so, and wrong analytics are worse than none.                                                                                  |
| Content generation           | **Stub**                               | Nothing. There is no useful simple version of generating questions from course material.                                                                                                    |
| Practice cards from the chat | **Working simple version**             | Chat drafts cards with one retrieval call each, and only the student can save them ([ADR 0027](./0027-plan-first-retrieval-backed-card-generation.md)). Without a retrieval server, absent. |
| Feedback and grading         | **Degraded default**                   | Deterministic rubric scoring without AI.                                                                                                                                                    |

**Public always owns** the contracts, authorization, product state and UI, also for a stub. Only the computation is private.

**For tutoring, MCP is the public API.** Chat connects to servers by URL (`apps/chat/src/services/mcpClients.ts`) and shows their results as sources. It does not know what happens behind them. With a `doc_query` server, the same chat answers from course material. `chat-api` and `chat-engine` support both the public engine and the Mastra engine.

**Rules for a private engine:**

- It does no work on the KlickerUZH database. It gets its input through the contract and returns a final result.
- It knows nothing about the UI: no texts, languages or screens.
- Everything it needs from the product travels through the public API.

Moving a capability is therefore a redesign and not a file move. Keep the Git history where possible. The contract matters more.

## Consequences

- Self-hosting stays worthwhile: editor, quizzes, rubric scoring and a chatbot work alone. An operator can connect any MCP server.
- The UI must say when a feature needs Catalyst and must not fail silently.
- **Paid tier and availability are different checks.** An institution can have entitled users and no Catalyst services. `asUserWithCatalyst` alone does not show whether a stub is available.
- A new capability has no default. It needs a row in the table.
- The row for practice cards was added on 2026-08-21. It is the only place where drafting from course material is public, because each draft is grounded by the search of the installation and never becomes lecturer content.
