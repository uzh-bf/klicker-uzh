---
type: App Guide
title: Chat Platform
description: The apps/chat island — app router, auth guards, modes and prompts, authoring and publication, client state, and testing.
timestamp: '2026-12-22'
tags:
  - frontend
  - chat
  - ai
---

# Chat Platform (`apps/chat`)

**This app is an island: do not apply the pages-router conventions here.** It is the only Next.js **app-router** app (port 3004), reads chatbots and threads through Prisma in its own route handlers, uses **zustand** for client state, and renders chat with **assistant-ui** over the Vercel AI SDK. Only LTI account login and Manage proposals go through backend GraphQL.

Read next, depending on the task:

- [Chat models and credits](./chat-models-and-credits.md): registry, Auto routing, account usage switches, model evaluation.
- [Chat retrieval and sources](./chat-retrieval-and-sources.md): scoped knowledge bases, graph-assisted search, citations.
- [Course images and video frames](./course-image-retrieval.md): figures and recording stills in answers.
- [Feature flags](./feature-flags.md) and [Auth model](./auth-model.md) for access rules.

A Mastra-based `apps/chat-api` split is being explored in the draft PRs #5126 and #5129. Until it lands, the AI SDK route handlers are the production path ([ADR 0003](./adr/0003-chat-framework-upgrade.md)).

## Key points

- New participant routes use `withChatbotAuth`. It requires a session, a published chatbot and a `Participation`, and it ignores `isActive`.
- The system prompt is compiled on every request. Platform rules always win over lecturer text, retrieved text and student preferences.
- Edits to a published chatbot go live only after an administrator approves that exact version. Knowledge-base changes are the exception and apply at once.
- The exam chat runs the same image with `CHAT_ASSESSMENT_MODE=true`. Decide for each new route or tool how it behaves there.
- Cancelled answers are saved in `onAbort`. Provider errors never reach students or storage.
- Do not run the chat `check` script while the dev stack is running. It breaks every chat route until a restart.

## Structure

- `src/app/api/chatbots/[chatbotId]/…`: participant route handlers (chat stream, threads, attachments, feedback).
- `src/app/api/manage/…`: the lecturer assistant and the owner preview.
- `src/lib/server/`: guards, model registry, prompt compiler, persistence helpers, telemetry.
- `src/services/`: MCP clients, credits, account usage, manage proposals.
- `src/stores/`: zustand stores; `src/hooks/useChatResponse.ts` is the streaming transport.
- `src/prompts/*.hbs`: all platform prompt text.
- `src/components/workspace/`: the side panel for the knowledge graph and thread artifacts.
- `src/components/ui/`: the app's own shadcn-style primitives, separate from `@uzh-bf/design-system`.

The production image runs the Next standalone server. A successful source build does not prove the copied layout; smoke-test the container after changing the Dockerfile or traced assets such as prompt templates.

Changing the streaming transport: keep `consumeSseStream: consumeStream` in `toUIMessageStreamResponse`, or abort callbacks and partial-answer persistence stop running. Upgrade `ai`, `@ai-sdk/openai` and `@ai-sdk/mcp` together; a mismatched `provider-utils` once crashed on sparse tool-call indexes ([solution](./solutions/runtime-error/ai-sdk-sparse-stream-tool-call-index.md)).

## LTI participant transport

`/auth/lti` resolves a verified account or guest launch through the backend. Account sessions use the shared HttpOnly `participant_token` cookie. Where the browser blocks cookies, account entry falls back to the chatbot-scoped PWA embed token (`_pe`) and guest entry to the Chat guest token (`_t`). Neither carries a raw account token. A launch clears the previous transports, so an earlier guest session cannot override a newly chosen account. See [LTI chatbot entry](./auth-model.md#lti-chatbot-entry).

## Auth guard pattern (route handlers)

Use `withChatbotAuth(req, chatbotId)` (`src/lib/server/apiGuards.ts`) for new participant routes. It verifies the participant session, requires a `PUBLISHED` chatbot (404 otherwise), and requires a `Participation` row in its course. `Participation.isActive` is the leaderboard opt-in and is never part of a guard. Page and API access share `resolveParticipantIdentity` and `authorizeIdentityForChatbot`.

Chat needs the backend's `APP_SECRET` and `DATABASE_URL`; without them cookies do not verify and chatbots do not load.

`src/proxy.ts` redirects every unauthenticated page request to `/noLogin`, except for an explicit allowlist. **Add new files in `apps/chat/public/` to that allowlist**, or pages like `/noLogin` cannot load them. `src/app/noLogin/page.tsx` must pass an absolute chat URL as `redirect_to`, because the PWA resolves a relative one against its own domain.

### Exam chat

The same image serves exams with `CHAT_ASSESSMENT_MODE=true` (`src/lib/assessmentMode.ts`). It accepts only the auth app's Edu-ID participant session and returns 404 for LTI, embedded, preview and Manage entry points. Several features check `isAssessmentMode()`, including thread edits, feedback, explanations and tab handoff. A new route or tool must decide explicitly how it behaves in exam mode.

## Manage assistant

The embedded lecturer assistant is a separate route family under `src/app/api/manage/`. It verifies the lecturer's NextAuth cookie, mints a short-lived internal token for `apps/mcp-lecturer`, and saves drafts only through signed proposals that the lecturer confirms ([trust boundary](./auth-model.md#lecturer-mcp-and-manage-assistant)).

- **The gate is enforced per request on the server** by `getManageAssistantCapability`: a Catalyst session, the live `betaEnabled` preference, and the `ai-beta` flag. Hiding the launcher is not what protects the routes. The assistant does not need `aiFeaturesEnabled`, which governs knowledge bases and chatbots.
- `GET /api/manage/capabilities` is advisory. It reports `draft-and-read`, `read-only` or `unavailable`; every chat turn classifies the MCP inventory again and passes only known tools to the model.
- **Browser input is untrusted.** Every message is rebuilt from allowlisted fields, and browser-supplied tool, reasoning and system parts are dropped. The one exception is the opaque token of a signed proposal, which the server verifies so a lecturer can say "make this question German".
- The route handles its own body limits (16 MiB, 30 s read, 60 s total) and is therefore excluded from the proxy matcher, which would truncate bodies at 10 MiB. Only one request per pod parses a body at a time; an overlapping one gets a retryable 503.
- `createManageAssistantModel` throws without `OPENAI_API_KEY`, while participant chat falls back to a placeholder key that the local LiteLLM accepts. The devcontainer sets no key, so the assistant returns 500 there until you provide one.
- Conversations live only in the mounted iframe. Closing the dock keeps it, reloading the page starts over, and nothing is stored. Keep the iframe mounted across close and reopen.

Quality baselines and the live evaluator are documented in `apps/chat/evaluation/manage-assistant/README.md`.

## Student practice MCP (`apps/mcp-student`)

Practice questions reach the chat through a FastMCP server (port 7080) that reads through persisted GraphQL, not Prisma. `verifyParticipantSession` requires a token with `purpose: student-mcp`, the `PARTICIPANT` role, an `actor` (`account` or `anonymous`), and a recognized scope. The purpose claim matters: without it, an ordinary participant session cookie signed with the same secret would open the service.

When a quiz does not appear, check these first:

- The lookup runs only in `tutor` mode and needs a matching chatbot and course plus a `Participation` row.
- A failed lookup degrades silently. The route logs `Student practice lookup failed; continuing without quiz candidates` and answers without the tool.
- The localhost fallback applies only in development. In production an unset `MCP_STUDENT_URL`/`MCP_STUDENT_HOST` turns the feature off.

`pnpm --filter @klicker-uzh/mcp-student smoke:negative` exercises the rejections against a running service.

## Models, credits and account usage

See [Chat models and credits](./chat-models-and-credits.md). Account usage activation is described [there](./chat-models-and-credits.md#account-usage-activation), and so is [comparing models on a deployed chat](./chat-models-and-credits.md#comparing-models-on-a-deployed-chat).

## Chat modes

Standard modes are Tutor, Explainer, Quizzer and Writing Coach. Lecturers can add custom modes, which need administrator approval. `src/lib/server/effectiveChatModes.ts` decides which modes a chatbot offers, and every consumer uses it: layout, settings endpoint, request validation and MCP selection.

- At least one standard or custom mode must be enabled to submit a chatbot; any single one is enough. A draft may have none.
- A mode without a retrieval binding stays available. A mode whose declared required binding fails returns an error at request time instead of disappearing.
- Quizzer inherits Tutor's retrieval binding unless it has its own row for that server. A disabled own row blocks the inheritance. With a binding, it must retrieve on its first step and fails closed when the tool is missing; without one it practises on the learner's topic.
- Writing Coach starts disabled, uses only its own bindings, and gives feedback without rewriting the text.
- Participants see reasoning only in standard modes, and in custom modes with `showReasoning`. The server strips it, because a summary can reveal a role-play persona.
- A thread's stored mode is the `chatMode` of its latest message, so switching mode without sending leaves no trace.

## Runtime system-prompt policy

`src/lib/server/systemPromptCompiler.ts:compileSystemPrompt` composes the prompt on **every request**. A platform prompt change therefore applies to all chatbots on deployment, without a data migration. The order is:

1. course data, serialized as JSON;
2. stored lecturer guidance for a standard mode, at lower priority;
3. typed lecturer context (audience, prior knowledge, scope note);
4. the platform contract of the mode, or the persona of a custom mode;
5. [student answer preferences](#student-answer-style-and-tone), when set;
6. fixed contracts for attachments, course scope, evidence, privacy, assessed work and safety, output format, citations (only with a document-query tool), and language.

Later fixed contracts override lecturer text, retrieved material and user attempts to change the rules. Stored prompts are never returned to the client.

- Edit wording in `src/prompts/*.hbs` and keep order and conditions in the compiler. Lecturer text is interpolated as data, never used as template source. Templates are cached, so restart the chat server after an edit.
- `CHAT_TUTOR_PROMPT_VERSION=v1` (`chat.tutorPromptVersion` in Helm) returns to the previous Tutor template.
- **The reply language needs a reminder at the end.** Bilingual retrieved chunks pulled English conversations into German, so `prepareStep` appends `reply-language-reminder` after the conversation on every step. German answers use Swiss Standard German (`ss`, never `ß`).
- Custom personas hold 10,000 characters, or 100,000 for lecturers with `chatbot-long-custom-prompts`.
- Unit tests prove composition only. Whether a model follows the prompt needs an authorized live evaluation.

### Student answer style and tone

Students choose an answer format (`balanced` or `bullets`) and a tone (`neutral`, `friendly`, `direct`). These change how answers read, never how much help the student gets, and the UI must not claim a learning benefit ([ADR 0054](./adr/0054-student-answer-style-layer.md)). The choice lives in the browser and travels with each request; unknown values fall back to the default. With both defaults the prompt and its cache key stay unchanged.

Lecturers can turn the choice off per chatbot (`Chatbot.answerPreferencesEnabled`), and the route then ignores the values.

### Custom-mode role-play settings

Custom modes keep all fixed protections, but decline in the persona's voice and let persona formatting win over generic Markdown guidance. Two optional fields in `customModeConfig`:

- `replyLanguage` (`en` or `de`) fixes the reply language, even against an explicit user request.
- `meetingClock` (`ELAPSED` or `ELAPSED_AND_TIME`) tells the model the minutes since the thread's first message. It is added to the trailing reminder, so the cached prompt prefix stays stable.

## Provider request cache boundaries

Two mechanisms are easy to confuse. LiteLLM's exact-response cache is bypassed for default provider requests. The provider's prompt cache is encouraged with a key derived from deployment, chatbot, mode, tools and one of four thread buckets (`src/lib/server/promptCacheIdentity.ts`).

Keep the cached prefix stable: per-turn context belongs in messages after the instructions, and tools keep a deterministic order. A chatbot with a custom API key counts as custom routing and gets neither behavior. Tests prove request shaping only, not cache hits or savings.

## Owner-governed response examples

Each chatbot has one `ResponseExampleSet`. Examples carry their mode, the student message, a reference answer, and the exact source lineage. Approved edits replace the row; there is no revision history. The domain rules are in [Domain model](./domain-model.md#chatbot-response-examples).

- Only the owner sees and reviews the set. The `chatbot-response-examples` flag hides the review UI and does not change how chat uses approved examples.
- Capture from the owner preview creates a `CANDIDATE` from a signed, single-use receipt. It needs exactly one live knowledge base and complete chunk lineage, so it is unavailable for plural retrieval and for unapproved custom modes.

## Participant entry points (course page)

The PWA header shows an "AI tutor" button for the first published chatbot of the course (`courseChatbots[0]`). The query can return several, but there is no ordering field and no multi-chatbot design yet.

`courseChatbots` is deliberately **not** guarded with `withAuth(asParticipant)`. Course pages are public, and an `Unauthorized` error would make the PWA redirect every anonymous visitor to the login page. The service returns `[]` instead.

## Framed layouts and new tabs

Two facts are independent: `useEmbedded` reads the explicit `?embed=1` contract, while `useFramed` detects any host frame. LMS launches are framed but not embedded, and get the compact, headerless participant layout.

- The composer keeps a 16-pixel font, because iOS Safari zooms on focus below that size. Touch targets stay at 44 pixels.
- "Open in new tab" needs a handoff, because the frame's session is partitioned to the host site. `POST /api/chatbots/:id/handoff` returns a URL with a 60-second token, and `/auth/handoff` sets a session scoped to that chatbot.
- Hosts that sandbox the frame need `allow-popups` and `allow-popups-to-escape-sandbox`.

## Lecturer authoring and publication contract

The live chatbot fields stay canonical for participants. Owner edits collect in `draftConfig` with a `revisionStatus` and a monotonic `revisionVersion`, and go live only when an administrator approves that exact version ([ADR 0043](./adr/0043-review-chatbot-revisions-before-activation.md), [ADR 0020](./adr/0020-two-tier-chatbot-approval.md)).

- Every setup write passes the expected version, and a stale one is rejected as a conflict. Never drop the lecturer's unsaved input on a conflict.
- A pending submission is immutable. Rejection needs a reason and leaves the live configuration in place. Paused chatbots cannot be edited or approved.
- Knowledge-base bindings and response examples are **outside** the revision and apply immediately. The setup page has to say which kind of change a section makes ([ADR 0053](./adr/0053-one-status-driven-chatbot-setup-page.md)).
- Changing the disclaimer creates a new disclaimer identity. Participants accept again after approval ([ADR 0042](./adr/0042-version-chatbot-disclaimers-by-replacement.md)).
- Changing participant credits never clamps or refills existing balances. A new reset period counts from its activation.
- Accounts can prepare drafts without AI access; publishing requires it. Approval grants no usage budget.

The student concept map (`knowledgeGraphVisible`) and graph-assisted search (`knowledgeGraphRetrievalEnabled`) are independent settings that follow the same approval.

## Workspace panel

The conversation shares its row with one panel that shows either the knowledge graph or one thread artifact, never both. To add an artifact type, extend `ChatCanvasArtifactData` and its open size in `chat-workspace-context.tsx`, add the panel to `WORKSPACE_PANELS` in `chat-workspace-layout.tsx`, and register the message card through `artifacts.register` with the `data-canvas-artifact*` attributes.

Only one live copy of an explanation frame may run, so its inline card collapses while the panel shows it. Interactive explanations come from the Catalyst explainer service (`EXPLAINER_SERVICE_URL`, `EXPLAINER_SERVICE_TOKEN`) behind the `interactive-explanations` flag and a per-chatbot setting. Without the service, the tool is not offered.

Student graph reads are bounded per process (`src/services/knowledgeGraphAdmission.ts`), and limits multiply across replicas. The student view rejects a stale graph, and content already shown in a browser cannot be recalled. Truncated results do not promise a stable or complete ranking, and a changed publication rejects the read instead of showing another concept under the same ID.

## Document attachments

Students can attach up to three documents (PDF, `.docx`, text). Parsing runs in the browser and the original file is never uploaded. A scan without selectable text is refused, because there is no OCR.

- **The block header is a stored format.** Extracted text travels inside the user message between `--- Attached document: … ---` markers (`documentText.ts`), and history parses them back into file chips. Changing the wording breaks existing messages.
- **Data boundary:** the text is stored in `ChatMessage.content` and sent to the provider with every later turn. The client-side length cap is a UX rule, not enforcement.
- PDFs of up to ten pages are also sent as page images for the current turn when the effective model reads images. The images are not stored. Only a visual summary is kept, as a `ChatAttachment` row whose image fields are `null`, so load image history with `IMAGE_ROW_FILTER`.
- When pages are dropped (model without image support, or rejected pages), the header is rewritten so that neither prompt nor chip claims a visual review.

## Speech

Read-aloud and dictation are **on-device only**. Read-aloud uses a voice with `localService`, because Chrome also lists network voices that send the text to Google. Dictation always sets `processLocally = true` and has no cloud fallback. The controls stay hidden when no local voice or language pack exists, and in embedded chats. Headless Chromium crashes on the dictation probe, so tests set `window.__dictationFake`.

## Localization

Chat has no locale switcher. The locale comes from the `NEXT_LOCALE` cookie and falls back to `en`; `/manage` and embedded entry points may pass a validated `locale` query. It is resolved in the chat-local `getRequestConfig` (`src/types/i18n.ts`, [ADR 0001](./adr/0001-chat-locale-from-cookie.md)). Use the static `messagesByLocale` map: Turbopack cannot resolve a dynamic import of the message package. A missing German or English key fails `pnpm --filter @klicker-uzh/chat check`.

- **Mode keys and reasoning efforts are free-form strings.** Format them with `formatModeLabel` and `formatReasoningEffort`. A new effort id needs an entry in `KNOWN_REASONING_EFFORTS` and both message files, or students see the raw English id.
- **Select ICU plurals on the displayed number.** Passing the raw 1.2 prints "1 credits".
- Do not put user-facing English in the store. Map API errors to `null` or a code and let the component localize it.

## Message feedback and Langfuse

Ratings are stored in `ChatMessage.rating` ([ADR 0002](./adr/0002-message-feedback-as-a-rating-field.md)) and nothing reads them yet, so do not present them as a feedback loop. The feedback route reports someone else's message as 404. `chatStore.rateMessage` owns rating state; assistant-ui's feedback adapter is not used, because it cannot retract a vote.

Langfuse tracing is off unless `CHAT_ENABLE_AI_TELEMETRY=true` and the public key, secret key and `LANGFUSE_BASE_URL` are set. **Traces are metadata only:** no prompts, answers, tool payloads, or raw user, thread and chatbot IDs. Turns of a thread share a pseudonymous session. Export failures never affect the answer. Exam turns carry the `assessment` tag in the same project.

## Theming and design tokens

- **The light token block must be `:root:root`, not `:root`.** assistant-ui defines the same tokens at `:root` in a chunk that loads later and would win. The same applies to the `fine-pointer` variant in `globals.css`: keep its raised specificity.
- Use the semantic tokens instead of raw grays. `text-muted-foreground` on `bg-muted` misses WCAG AA, so use `text-foreground` there.
- There is no dark mode.
- Darken saturated surfaces on hover. `hover:bg-destructive/90` drops white text below AA.
- `SidebarTrigger` and `SidebarRail` from the design system carry a hardcoded English label, so pass a localized `aria-label`. Pass `id` to `Select` and point a label at it.

## Client-state gotchas

- **Zustand async actions must set fallback state in `catch`**, or the UI hangs in its loading state.
- **Cancelled turns persist in `onAbort`, not `onEnd`.** `onEnd` returns early after an abort; letting it run once overwrote the partial answer and its credits.
- **Stopped turns end with a `chat-stopped` data part**, not with text. The client renders the localized notice. `chat-error` parts exist only on the client and never persist.
- **Provider errors never reach storage or students.** `mapAssistantStepContent` and `normalizeLiveToolOutput` replace tool errors with a generic result. Keep both paths aligned.
- **Send message edits through `messageRuntime.composer.send({ startRun: true })`.** `threadRuntime.append()` turns an edit of the first message into a new turn instead of a branch.
- **`ComposerPrimitive.AttachmentDropzone` must wrap the normal and the edit composer**, or the browser navigates to a dropped file.
- **The viewport is the only scroller.** Keep `interactiveWidget: 'resizes-content'` and the composer in normal flow, or the Android keyboard covers the conversation.
- **Avoid replacing row components while streaming.** `RuntimeProvider` selects narrowly and memoizes adapters; a remount shows as flicker.
- **Streamed math is held back until its closing delimiter arrives** (`src/lib/markdown/streamingMath.ts`), so an unfinished formula never renders as raw LaTeX.
- The history rail derives from the active branch path and stores nothing.
- To diagnose a generic error bubble on staging, match the request time with the pod logs (`failed to pipe response`, `stream.error`, `[chat] Answer stream aborted`) before changing timeouts or routing.

## Testing

```bash
devrouter ensure . --profile chat,ai,mcp
```

This starts the seeded Benibot with a deterministic `doc_query` fixture on port 1417. Keep Auto Mode selected and ask: "Use the local MCP tool to test the integration. Search for `portfolio diversification` and tell me the exact marker it returns." A pass shows a completed tool call, `KLICKER_LOCAL_MCP_OK` in the answer and a source card, all still there after a reload. It proves wiring, not retrieval quality. Real answers need an upstream key ([OpenRouter local chat](./solutions/integration/openrouter-local-chat-runtime.md)).

- Unit tests live in `apps/chat/test/` and run with `pnpm --filter @klicker-uzh/chat test:run`. There is no DOM environment: extract decisions into pure modules next to the component.
- All test files share **one fork**. A file that stubs `window`, `URL` or `document` must call `vi.unstubAllGlobals()` in `afterEach`.
- E2E coverage is in `playwright/tests/Y-chat*.spec.ts`. Seed tool results in the raw MCP envelope, as production sends them.
- A desktop screenshot does not prove mobile keyboard behavior. Use Android Chrome or mobile emulation.
- **Do not run `pnpm --filter @klicker-uzh/chat check` while the dev stack is running.** Its `next typegen` rewrites the `.next/` directory of the running server, and every chat route then returns 404 without a log entry. Restart with `devrouter ensure .`.
