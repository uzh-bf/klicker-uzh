---
type: Guide
title: Chat Retrieval and Sources
description: Knowledge-base scoping, required MCP tools, graph-assisted search, source normalization, and citations in chat.
timestamp: '2026-12-22'
tags:
  - chat
  - ai
  - rag
  - mcp
  - citations
---

# Chat retrieval and sources

**An answer's sources are derived from the message's own tool results. There is no source column or API field** ([ADR 0004](./adr/0004-chat-citations-from-tool-call-parts.md)). Source cards, inline chips, the activity chip and the citation prompt all depend on one predicate, `isDocQueryToolName`. A document tool that it does not recognize loses all four without an error.

For figures and recording stills, see [Course images and video frames](./course-image-retrieval.md).

## Key points

- The knowledge base comes from the chatbot's stored binding and travels in a signed five-minute token. Clients never choose it.
- A required document search that is unavailable fails the turn with `503`. An optional one is skipped.
- Citation numbers restart with every message and stay stable across repeated searches within it.
- Graph-assisted search can only add passages. It never replaces the ordinary result, and graph text is never a citation.
- Show "No results" only when the search explicitly returned nothing.

## Knowledge-base scope

Retrieval is configured per mode ([ADR 0050](./adr/0050-per-mode-retrieval-scope-and-kb-attachment.md)). The chat route takes the knowledge-base ID from the chatbot's stored binding, never from the client. The binding is a row for the MCP server named exactly `KB`, with these parameters:

```json
{ "required": true, "toolAlias": "doc_query", "kb_id": "<UUID>" }
```

- A chatbot's enabled `KB` rows must share one server ID and one `kb_id`, with at most one row per mode. Any other combination returns `503 REQUIRED_MCP_UNAVAILABLE` before provider work.
- A mode without a `KB` row is valid and answers without grounding.
- Quizzer inherits Tutor's binding. An approved custom mode inherits the binding of Tutor or Explainer. An enabled exact row takes precedence, and a disabled Quizzer row blocks inheritance.
- `attachKbToChatbot` therefore writes rows only for Tutor and Explainer. It repoints enabled exact rows, disables rows of removed modes, and never re-enables a disabled one.

`signDocQueryScopeToken` signs a five-minute ES256 token with `kb_id`, `chatbot_id`, the thread as subject and a unique `jti`. It travels in `X-Doc-Query-Scope-Token`, while `Authorization` carries only the transport credential. The token contains no participant identity. The `DOC_QUERY_SCOPE_*` variables configure issuer, audience, key ID and private key; [CI and deployment](./ci-and-deployment.md#doc-query-scope-token-ownership-on-v3-ai) covers key ownership.

When verifying isolation between courses, use a unique source reference of the foreign corpus as negative evidence. A shared subject term proves nothing.

## Required and optional tools

An MCP configuration is optional by default: if the server is down, chat answers without it. `{ "required": true, "toolAlias": "<name>" }` makes it strict. A strict configuration must allow exactly one matching raw tool, is exposed under the alias, and fails the turn with `503` when it is unavailable. No credits are used and no message is kept.

`toSafeToolName` prefixes tool names with the server name, and adds an eight-character hash when the name is too long or collides. One tool can therefore appear as `doc_query`, `KB_doc_query` or `KB_doc_query_1a2b3c4d`. The hash length is shared through `src/lib/config/toolNames.ts` by the code that builds and the code that matches names.

## Graph-assisted search

With `knowledgeGraphRetrievalEnabled` and the owner's `ai-beta` access, the document search may add **at most one** expanded query. The hints are neighboring concept names from the published knowledge graph (`packages/knowledge-graph/src/retrieval.ts`).

- Every passage of the original query stays in the result. Expansion only appends a bounded number of new passages.
- Graph text is never a citation. Only document passages are.
- A stale graph, a failed expansion or an overflow falls back to the ordinary result. A changed knowledge-base binding or lost course access suppresses both results.
- A concept matches only by its complete label, with simple singular and plural forms. Aliases and translations fall back to ordinary search.
- The owner preview always uses ordinary search.
- `[chat.graph_retrieval]` log events contain counts and an outcome, no content. `fused` means that a new passage was added, not that the answer improved.
- Turning off a hosted flag is not an instant kill switch, because clients accept cached flags for up to 120 seconds.

The native tests need a disposable FalkorDB and skip without an explicit port. A skipped run proves nothing.

```bash
devrouter exec <checkout> -- env \
  GRAPH_RETRIEVAL_TEST_HOST=host.docker.internal \
  GRAPH_RETRIEVAL_TEST_PORT=<disposable-port> \
  pnpm --filter @klicker-uzh/chat test:run \
  test/graph-assisted-doc-query.integration.test.ts
```

For the browser test, publish the fixture with `apps/chat/scripts/seed-graph-e2e.mjs` (dry run unless `DRY_RUN=false`). Then run `Y-chat-knowledge-graph.spec.ts` with `--preserve-database` and `--runtime-profile chat,manage,mcp`.

The graph and the document index are built independently from the same sources ([input ownership](./adr/canonical-ingestion-input-ownership.md)).

## Sources and citations

`src/lib/sources/normalizeSources.ts` turns tool results into numbered sources and never throws. It unwraps raw MCP envelopes, JSON strings and FastMCP's `structuredContent.result`, and treats the literal `"N/A"` as missing.

**Numbering**

- Sources are numbered 1 to N in order of first appearance across all document searches of **one message**. Every message starts again at `[1]`.
- A source that a later search returns again keeps its number. The prompt tells the model to reuse it.
- Sources are deduplicated by file, start page, URL and video range.
- The limit is 99. Further sources reach the model with a null index, so it can read but not cite them.
- `withModelCitationIndices` writes the same numbers into the model-facing tool results. Stored results stay unchanged.
- A marker outside 1 to N stays plain text. That is the intended failure mode.

**Page numbers**

- A card shows the pages that the answer cites, such as `2–3, 7`. It never shows the span that retrieval returned, because one question can hit chunks across a whole script.
- Without cited pages, a card shows a printed page label only when all chunks agree on it.
- The physical PDF page is used only for navigation (`#page=`), never displayed as a page number.
- A numeric `labeled_page_number` is always a page, never a number of seconds.

**Links:** `source_url` wins over `reference` for navigation. Internal ingestion URLs and unsafe URLs never become links, and a missing origin stays missing.

**Rendering**

- `remarkCitationMarkers` rewrites `[n]` and ranges in Markdown text nodes only, so code and link labels are safe. Read sources through `MessageSourcesContext` instead of parsing tool JSON in a component.
- A chip must wrap together with the word it cites. This needs both the whitespace stripping in `splitCitationMarkers` and the word joiner on both sides of `CitationChip`. Removing either brings back orphaned chips.
- `line-clamp-2` needs `display: -webkit-box`. Adding `block` disables it silently.

**Retrieval states:** "No results" appears only for an explicitly empty result. A cancelled search leaves a placeholder result and must not be shown as an empty one. Raw errors from the retrieval service never reach participants.

Whether a model follows the citation contract cannot be proven by unit tests. It needs a live evaluation.
