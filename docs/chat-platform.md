---
type: App Guide
title: Chat Platform
description: The apps/chat island — app router, zustand, assistant-ui, route-handler auth guards, and the model registry.
timestamp: '2026-09-01'
tags:
  - frontend
  - chat
  - ai
---

# Chat Platform (`apps/chat`)

> **Framework status (2026-08-03):** the AI-SDK route-handler layer described
> here **is** the current production path — the AI SDK 7 / assistant-ui 0.15
> upgrade shipped with this branch ([ADR 0003](./adr/0003-chat-framework-upgrade.md)).
> A Mastra-based `apps/chat-api` service split remains an open exploration in the
> draft PRs #5126 / #5129 (tutor architecture in #5129) with no landing date, so
> build on this layer as normal production work; the earlier "don't invest here"
> framing is obsolete. Staged doc/skill changes for that exploration:
> `project/plans_future/2026-07-07-wiki-skills-migration-roadmap.md`.

**This app is an island — do not apply the pages-router conventions here.** It is the only Next.js **app-router** app (port 3004), talks to the backend's Prisma models directly through its own API route handlers; LTI account login, Manage proposals and personal cards call persisted backend GraphQL operations, uses **zustand** for client state (nowhere else in the repo), and renders chat via **assistant-ui** (`@assistant-ui/react`) over the Vercel AI SDK (`@ai-sdk/*`). The current runtime keeps the app's `useChatResponse` transport adapter after the U5 `useAISDKRuntime` spike gate was not verifiable without a live model key. Domain models live in `packages/prisma` `chat.prisma` (chatbots, threads, messages, credits as `Decimal(18,6)`).

The app runs Next.js 16 / React 19 and uses Turbopack for development, test, and production builds (`apps/chat/package.json:scripts`). Control, manage, and PWA production builds retain Webpack for service-worker compatibility. The chat production image copies the Next standalone server from `.next/standalone` and starts `apps/chat/server.js` (`apps/chat/Dockerfile`). Verify that path with a production build and container smoke test; a successful source build alone does not prove the runtime copy layout.

## Participant-owned practice cards

Standard chat modes offer the personal-card tools only when the chatbot has a
`doc_query`-style MCP tool, the server-side `personal-card-generation` flag is
on for the participant and chatbot, and the participant has credits left.
Custom modes and assessment chats never offer them. The flag defaults to false
and any evaluation error denies; the turn then has the same tools, prompt,
steps and response stream as a chat without the feature. Saved cards remain
usable on the PWA practice page. With the flag on, the plan tool can run only
after a retrieval in the current turn returned usable chunks. The approval button sends a visible
user message and a persisted plan/tool-call identifier; the route rechecks
participant, thread, chatbot course, latest plan, credit, capability, and
one-shot approval claim before forcing `generate_cards`.

Each generation accepts at most five cards. Every generated card performs its
own bounded retrieval and structured model call. The nested retrieval sends one
field, `question` or `query`, whichever the discovered tool schema declares;
strict MCP servers reject unknown input fields. Normalization accepts at most 32 chunks and 128 KiB of
aggregate UTF-8 chunk text before that evidence enters the generation calls.
Its cited chunk IDs must be a non-empty subset of that retrieval. The generator
returns either a ready card or structured
`insufficient_evidence`; an abstention contains no card prose and never enters
the candidate list. Ready cards may not expose cited chunk IDs or the retrieval
protocol markers in participant-facing content. Only grouped, bounded,
source-body-free references are persisted. A card that cannot be produced
returns one of the bounded failure codes `retrieval_unavailable`,
`insufficient_evidence`, or `generation_failed`; raw provider and retrieval
diagnostics never cross the Chat API. The chat API joins saved state by
assistant message, tool call, and candidate ID, so a frozen tool result never
claims a card was saved. Cards are acted on individually: Save sends only this
lineage to GraphQL. The backend reloads the participant- and course-owned
terminal `generate_cards` result, verifies the accepted plan and generation
lease against a currently published chatbot, and creates the participant-owned
row from that persisted candidate.
The browser and Chat route never supply card content or references to either
candidate-decision mutation. Discard sends the same message, tool-call, and
candidate lineage as Save. The backend reloads and verifies the persisted
terminal candidate before writing a `PersonalElementDiscard` keyed by
participant, course, and candidate. That discard record is returned with the
saved-state lookup and is checked again inside the serializable GraphQL save
transaction, so a discarded card stays discarded across reloads and
save/discard races.
The discard route uses the same serializable service boundary and returns a
conflict if the card was saved first.
Candidate actions appear only after the completed assistant message is in the
active thread. The client retries the brief stream-to-persistence race, then
fails closed with an explicit retry action if durable decision state is still
unavailable.
`list_personal_elements` returns the participant's course-scoped compact rows;
`revise_personal_element` checks the current version, creates a grounded full
revision, and returns it as pending tool state without writing the card
directly. The live conversation never presents that pending state as a
confirmed update. After the assistant message is terminal and persisted, Chat
sends only its course, message, and tool-call linkage to GraphQL. The backend
reconstructs that result and atomically replaces the complete card and
source-reference set. Chat changes the persisted tool result to updated only
after it can also persist the confirmed element version.
If both confirmation attempts fail at the transport boundary, Chat replaces
the durable tool result with an explicit unconfirmed state instead of claiming
that the revision succeeded.
Insufficient evidence leaves both unchanged. Candidate cards do not have a
separate unsaved-revision path; each generated card is either saved or
discarded. The server-only GraphQL service is the single owner of
authorization, caps, and revision semantics.

Personal-element access is GraphQL-only for operations: the Chat server mints
a short-lived participant JWT and calls the persisted-query operations
through `src/lib/server/personalElements/graphqlClient.ts` instead of
importing backend services. The client exposes list, lineage-only save and
discard, lease mutations, plan preparation, candidate validation, a narrow
generation-context query, the narrow saved-candidate lookup, and update
operations. Manual update operations cannot submit source references; generated
revision persistence is a separate linkage-only operation. The generation
context contains only the backend-owned course
language and saved titles. Accepted-plan setup loads only saved candidate IDs,
not full personal elements. Before creating or reclaiming a lease, the backend
verifies current course participation, a published chatbot, the exact ready
plan tool result, a live server-claimed assistant attempt on that plan's branch,
and the absence of a newer ready plan on the same branch. Lease completion also
requires the completed assistant message to contain a terminal card-generation
result. Lease and discard state reads that GraphQL does
not yet expose stay as participant-scoped Prisma reads inside the adapter. The
backend owns authorization, caps, duplicate policy, candidate provenance, and
revision semantics.

Chatbot route recovery is intentionally split by cause. `src/app/[chatbotId]/layout.tsx` validates the route parameter as a UUID before querying Prisma, then calls `notFound()` for malformed or absent chatbot IDs; the root `src/app/not-found.tsx` preserves the 404 status while showing branded recovery and a safe return link. The root `src/app/error.tsx` sits above the dynamic layout, uses Next's `unstable_retry` callback to refresh a failed server payload, and exposes only retry/return actions; it never renders the underlying error text. The loading state in `src/components/assistant.tsx` uses the same branded card/skeleton language, and `/noLogin` keeps only a concise return notice instead of printing the UUID-bearing redirect URL.

## Structure

- `src/app/api/chatbots/[chatbotId]/…` — route handlers (chat streaming, attachments, threads).
- `src/lib/server/` — server-only helpers: auth/model configuration, image handling, telemetry, and sanitized assistant-message persistence.
- `src/stores/` — zustand: `chatStore`, `composerStore`, `settingsStore`.
- `src/stores/ratingRequestCoordinator.ts` — per-thread/message serialization of rating requests.
- `src/components/thread.tsx`, `src/components/message-parts.tsx`, and `src/hooks/` — assistant-ui composition and transport.
- `src/components/history-rail.tsx` and `src/lib/history-rail.ts` — the read-only active-path history projection, transcript anchors, and responsive navigation rail.
- `src/components/ui/` — the app's own shadcn-style primitives (`tooltip.tsx`, `action-bar-button.ts`), separate from `@uzh-bf/design-system`.
- `src/lib/sources/` — the doc_query source normalizer (`normalizeSources.ts`) and the display helpers shared by cards and citation previews (`sourceDisplay.ts`).
- `src/components/source-preview-content.tsx` — the shared title, locator, excerpt, and optional navigation hint rendered inside source and citation tooltips.
- `src/lib/config/` — shared vocabulary and prompt configuration: chat modes, reasoning efforts, MCP tool-name matching, starter suggestions, models, prompts, allowed tools.
- `packages/util/src/citations.ts` — the shared, React-free Markdown citation
  parser and opt-in `[n]` marker transformer used by response-example checks
  and rendering. The student chat renderer keeps its app-local plugin.
- `src/lib/markdown/remarkCitationMarkers.ts` — the remark plugin that rewrites `[n]` and contiguous
  `[n–m]` markers into citation links. A marker may also carry a _labelled_ page detail the model
  added, such as `[1, p. 6–7]` or `[1, S. 8–18]`; the chip shows the number alone, and
  `extractCitedPages` reads that detail so the source card can show the pages the answer actually
  cites. A bare `[1, 2]` is deliberately not a citation: in real course answers that
  shape is far more often a math coordinate such as `[0, 1]`.
- `src/lib/toolOutput.ts` — live-SSE tool-result normalization (the streaming half of the provider-error redaction boundary).
- `src/lib/attachments/` — image and document attachment adapters plus attachment state and UI helpers.
- Local model proxy: the `litellm` compose service (port 4000).
- Local MCP fixture: `scripts/local-mcp-server.mjs` exposes a deterministic,
  read-only `doc_query` tool on port 1417 for the seeded Benibot. It returns
  synthetic Banking and Finance excerpts for matching topic or practice
  queries, including source pages, and returns no sources for unmatched terms.
- Local runtime profiles keep these capabilities independent: `chat` starts
  the Chat/PWA/API/Auth app set, `ai` starts LiteLLM, and `mcp` starts the
  fixture. Use `chat,ai,mcp` for the complete synthetic model/tool path; plain
  `chat` intentionally starts neither optional capability.

## LTI participant transport

`/auth/lti` resolves a verified account-or-guest launch through the backend. Account
sessions stay in the shared HttpOnly `participant_token` cookie. Cookie-less Chat
entry uses the existing chatbot/course-scoped PWA embed token (`_pe`); guest entry
uses the separate Chat guest token (`_t`). Neither fallback carries a raw account
session token. The launch clears both previous Chat sessionStorage transports and
the opposite scoped cookie before navigating, so an earlier guest cannot override
a newly chosen account.

The proxy overwrites `CHAT_SCOPED_TOKEN_HEADER` with a verified query token when
cookies are unavailable. The server layout verifies that token again. Page and API
access share `resolveParticipantIdentity` and `authorizeIdentityForChatbot`, which
retain publication, course binding and participation checks. Participation's
leaderboard opt-in flag does not control access. See [Auth Model](./auth-model.md#lti-chatbot-entry)
for launch precedence and coordinated rollout requirements.

## Owner-governed response examples

Klicker stores one canonical `ResponseExampleSet` per chatbot. Each current
example carries the exact `chatMode`, the student's message, a Markdown
reference answer, an intuitive response-style choice, an approval status, and
source/chunk/content-hash/citation-index/citation-anchor lineage. Approved
edits replace the current row immediately; there is no revision-history model.
The set digest changes with canonical example or lineage content, not reviewer
timestamps.

The owner-only GraphQL surface is the source of truth for lecturer review:
the owner can inspect the set, approve, edit and approve, or reject an entry.
Non-owners receive `null`. In owner preview, the first completed, grounded
answer can carry a short-lived signed receipt. The owner can use that receipt
once to create a `CANDIDATE`; capture rechecks account AI access, the chatbot, mode, source hashes,
and citation parity before writing. Capture never approves or publishes the
example, and participant chats cannot use this path. Local/test fixtures may
seed synthetic candidates and evidence solely to exercise the review lifecycle.
Manage mounts the review only while the `chatbot-response-examples` flag is on;
the flag does not change how the chat runtime uses approved examples.

General owner preview retains the selected mode's complete retrieval scope,
including plural knowledge bases and graph retrieval. Capture currently needs
one matching live knowledge-base attachment and explicit source/chunk/hash/anchor
lineage from the retrieval result. Missing lineage or a plural retrieval scope
leaves capture unavailable; display titles, excerpts and page numbers never
substitute for canonical evidence.
Custom modes defined only in the authored preview configuration remain
previewable, but capture is unavailable until the review mode contract supports
them. Legacy prompt-key modes retain their existing review support.

An enabled Quizzer appears in the mode list even without a knowledge base.
Capturing or approving a source-backed Quizzer example also requires an effective
document-query binding. A disabled exact Quizzer binding blocks inheritance on that server.
Existing examples remain visible for inspection and rejection when their mode
becomes unavailable; availability does not erase the lecturer's review record.

The chat route returns an AI SDK UI message stream and passes
`consumeSseStream: consumeStream` to `toUIMessageStreamResponse`. Keep this
explicit when changing the transport: it keeps the UI stream's abort lifecycle
consumed so abort callbacks and partial-response handling can run. It does not
detach upstream generation from `req.signal` or guarantee completion after a
client abort. The root layout also declares
`interactiveWidget: 'resizes-content'` alongside `viewportFit: 'cover'`; this
is required for Android keyboard resizing because the thread viewport is the
only conversation scroller. The standalone composer remains in the thread's
flex layout so expanded text, attachments, and errors reduce the viewport
instead of covering its final content; only embedded mode keeps the compact
overlay treatment.

The OpenAI-compatible `provider.chat(...)` path uses an aligned AI SDK 7 patch
train: `ai@7.0.52`, `@ai-sdk/openai@4.0.30`, and `@ai-sdk/mcp@2.0.25`, which
resolve `@ai-sdk/provider-utils@5.0.21`. The earlier provider-utils `5.0.12`
tracker stored streamed tool calls in an index-addressed array; a first tool
call at provider index `1` left a sparse entry that crashed during stream flush
with `hasFinished` read from `undefined`. The deterministic public-provider
fixture in `apps/chat/test/openai-chat-streaming.test.ts` covers this boundary
with injected SSE. A green fixture proves the local provider conversion path;
it does not replace a real-upstream first-turn staging smoke test.

## Provider request cache boundaries

The chat route keeps two cache mechanisms separate. `getModel` constructs a
default OpenAI-compatible provider or a chatbot-specific custom provider, and
`createOpenAIFetch` adds LiteLLM's exact-response bypass only to the default
provider request: `cache.no-cache` and `cache.no-store` are both `true`.
Custom endpoints retain their existing request fields. The same fetch boundary
continues to normalize assistant items for Responses requests.

A chatbot with a custom API key is treated as custom routing even when it has
no custom base URL and therefore still reaches the shared gateway. That
key-only path intentionally receives neither the default exact-response bypass
nor the default prompt-cache identity.

For default requests, `POST` passes the requested deployment identity,
transport family, cache scope (chatbot, mode and thread) and request tools (the
MCP tools plus the Tutor, Explainer and Quizzer `calculate` tool) to
`buildPromptCacheRequest`. The stable instructions stay in the request's
`instructions`, and per-turn context sits in a message before the new user
message, so the prefix of instructions and tools is identical for every thread
of a chatbot and mode. The helper hashes a versioned canonical projection of
the deployment, transport, chatbot, mode, provider-visible tools and a thread
bucket with SHA-256, then emits the provider-safe
`klicker:pc:v3:<50-hex-character-digest>` key and passes it to the OpenAI
provider. The bucket is one of four values derived from a seeded hash of the
thread id: threads share the cached prefix, a thread keeps its key on every
turn, and a busy chatbot spreads its traffic over a few keys instead of
pushing one key past the provider's per-key rate of about 15 requests per
minute. The owner preview uses the fixed `owner-preview` thread scope. Tool
execution functions, MCP clients, participant, user, message and request
identifiers, raw thread ids and raw tool-call identifiers are not identity
inputs. Tool input examples are excluded because
neither OpenAI transport serializes them. Tool provider options are excluded
for Chat Completions and limited to the OpenAI Responses options that reach the
request. The rebuilt tools retain runtime execution, and the route supplies
their deterministic `toolOrder` to both transport families.

Function-valued tool descriptions are resolved with an undefined tool context
for both the fingerprint and the provider request because this route does not
pass AI SDK `toolsContext`. Introducing context-dependent descriptions would
require extending this identity contract before they can participate safely.

The provider's implicit prompt-cache behavior remains the default; the route
does not override it with a deployment allow-list or an explicit
`promptCacheOptions.mode`. The route does not emit an explicit prompt-cache
breakpoint. The stable key is an optimization for provider cache matching, not
evidence of resolved router behavior or a provider cache hit.

`apps/chat/test/openai-cache-policy.test.ts` and
`apps/chat/test/prompt-cache-identity.test.ts` use synthetic, no-network Chat
Completions and Responses responses. They verify serialized cache fields,
canonical tool order, privacy-negative identity inputs, and the public AI SDK
`usage.inputTokenDetails` buckets for uncached, cache-read, and cache-write
tokens. The tests prove local request shaping and SDK response conversion only;
they do not prove LiteLLM, Redis, Azure OpenAI, router affinity, production
cache hits, latency, or cost savings.

## Auth guard pattern (route handlers)

The composed helper `withChatbotAuth(req, chatbotId)` (`src/lib/server/apiGuards.ts`) verifies the participant JWT, checks the published chatbot, and confirms that a `Participation` row exists for its course. It covers the standard `{ courseId: true }` case — use it for new routes and fall back to the individual guards only for a custom chatbot `select`. `getChatbotOr404` returns 404 for any non-`PUBLISHED` chatbot (`DRAFT`, `PENDING_APPROVAL`, `PAUSED`, `REJECTED`) and reads `status` as a guard-only field, so a participant can never reach an unpublished bot regardless of the projection a caller passes — the publication gate holds on every route (see [ADR 0020](./adr/0020-two-tier-chatbot-approval.md)). Existence of a `Participation` authorizes access; `isActive` is the leaderboard opt-in and is never part of this guard ([Domain model](./domain-model.md)). Participant identity comes from the same participant JWT cookies as the PWA ([Auth Model](./auth-model.md)); local chat dev therefore needs the backend's `APP_SECRET` and `DATABASE_URL` visible to the chat app, or cookies won't verify and Prisma can't load chatbots.

**Exam window.** In the exam chat (`CHAT_ASSESSMENT_MODE=true`), `requireExamWindowOpen` (`src/lib/server/examWindowGuard.ts`) runs after `withChatbotAuth` on the participant write routes: the chat turn, thread creation and practice submission. It reads the chatbot's `examOpensAt`, `examClosesAt` and `examDurationMinutes` and the student's `ParticipantInvitation.extraTimeMinutes`. The personal end is the earlier of the closing time and the first completed question plus the duration, each plus the extra time; `resolveExamWindow` in `src/lib/examWindow.ts` is the one calculation, shared with the participant UI. Outside the window the route returns 403 with `EXAM_NOT_OPEN` or `EXAM_CLOSED` and the window. Admission is decided when the question arrives, so an admitted turn runs to completion past the end, bounded by the assessment turn deadline. The only later admission is a resend within `EXAM_RETRY_GRACE_MS` after the end when the last answer failed before it, and only with the text of that same question. Among several invitations of one student, the longest extra time counts. All three settings null means no window. Owners change the window through `updateChatbotExamSchedule` and `adjustChatbotExamSchedule` (open now, close now, extend), outside the revision and approval flow; every change is recorded in `ChatbotExamScheduleChange`. Close now sets the closing time, so students with extra time keep it.

The embedded lecturer assistant is a separate route family under `src/app/api/manage/`. It verifies the lecturer's NextAuth cookie, mints a short-lived internal bearer token for `apps/mcp-lecturer`, and confirms signed draft proposals through the authenticated chat route. This is an internal service exchange, not an OAuth client flow; the complete trust boundary is documented in [Auth Model](./auth-model.md#lecturer-mcp-and-manage-assistant).

**The assistant gate is enforced server side.** `getManageAssistantCapability` in `src/lib/server/featureFlags.ts` first requires a Catalyst session and the account's live `betaEnabled` preference, then evaluates the `ai-beta` GrowthBook decision. It does not require the `aiFeaturesEnabled` approval that knowledge bases and chatbots need. A non-Catalyst session or an absent preference immediately disables access; an unusable flag decision returns temporary unavailability rather than an authorization denial. It covers the launcher in `apps/frontend-manage` (`src/components/Layout.tsx`, `src/components/assistant/ManageAssistantWidget.tsx`), the `/manage` page in `apps/chat`, `POST /api/manage/chat`, the lecturer MCP tools that route loads, and `POST /api/manage/proposals/confirm`. A previously minted proposal token does not bypass this gate. Database revocation applies on the next request; an explicit refreshed flag denial applies immediately, while failed refreshes follow the bounded process-local grace described in [Feature flags](./feature-flags.md). The API routes evaluate the gate per request, so hiding the launcher is not what protects them.

For knowledge bases and chatbots, the `aiFeaturesEnabled` entitlement is read live from the database rather than from the session token, so withdrawing it takes effect on the next request instead of at the lecturer's next sign-in. The assistant gate reads only the beta preference live; Catalyst comes from the session token. It is administered by email on the Manage admin panel (`setAiFeatures`), separately from `privatePreview`: one decides which unreleased features an account may see, the other whether it may spend model budget.

`GET /api/manage/capabilities` is an authenticated, private, no-store advisory
preflight for the embedded welcome. It opens a short-lived lecturer MCP client,
classifies the actual session-filtered inventory as `draft-and-read`,
`read-only`, or `unavailable`, then starts best-effort client teardown without
letting a slow close extend the response deadline.
The three-second server budget remains below the browser's five-second deadline,
and a best-effort per-pod limit allows 30 preflights per lecturer in five minutes
before returning a private, retryable `429`. The response exposes no tool names,
scopes, configuration, or failure detail.
The client starts in the conservative unavailable state. While the preflight is
checking, the welcome stays neutral: it does not advertise persistence or flash
degraded no-save limits. Once the preflight settles, curated-index documentation
help and explicit no-save authoring remain available in degraded states, and the
localized starter labels follow the active Manage locale. The client can retry
without reloading the iframe. A client-side preflight deadline
intentionally settles as retryable unavailable instead of auto-retrying in the
background; its parent-cancellation and timeout signals are composed without
requiring newer browser-only `AbortSignal.any` support. Every chat turn repeats
the same inventory classification; its
response header replaces stale preflight state, so the preflight never grants
write authority or promises a missing proposal tool. Chat requests reserve a
monotonic revision when they start, so only the latest-started response can
replace capability state even when concurrent responses finish out of order. A
latest chat response without a valid capability header, or a failed chat fetch,
settles the client as retryable unavailable instead of leaving it checking.
Canceling a chat request does not downgrade an already settled capability.
Before the inventory is passed to the model, the adapter keeps only the known read tools for
`read-only`, the known read and draft tools for `draft-and-read`, and no tools
for `unavailable`; unknown or mismatched tools fail closed so service-version
skew cannot contradict the advertised capability.

Generic boolean evaluation fails closed. The backend-owned AI capability instead distinguishes denial from dependency unavailability: missing SDK configuration, an absent `ai-beta` definition, or an unusable payload yields `temporarilyUnavailable` for accounts with both live AI approval and beta opt-in. This denies protected operations but can leave a visible disabled AI surface. Provision matching browser/server connections and register `ai-beta` with a false default before deploying that capability; missing configuration is not a silent dark-deploy mechanism. Where no GrowthBook exists at all — local development, the end-to-end suite — `FEATURE_FLAGS_FORCED_ON` and `NEXT_PUBLIC_FEATURE_FLAGS_FORCED_ON` name registered keys to force on. That override is honored only when the flag environment resolves to `development` or `test` and only when no SDK connection is configured, so setting it on a staging or production build turns nothing on.

The two chat surfaces also differ in how they handle a missing model key. The participant route falls back to `apiKey: process.env.OPENAI_API_KEY || 'no-key'` (`src/app/api/chatbots/[chatbotId]/chat/route.ts`), which the local LiteLLM proxy accepts, while `createManageAssistantModel` (`src/app/api/manage/chat/route.ts`) throws `OPENAI_API_KEY is required for the Manage assistant`. The devcontainer sets `OPENAI_BASE_URL` but no `OPENAI_API_KEY`, so the Manage assistant returns 500 there until the variable is set ([Getting Started](./getting-started.md#failure-signatures-fresh-clone--wrong-state)).

The Manage chat route authenticates before admitting work, and applies its per-lecturer rate limit only after it acquires the pod's request slot; a busy rejection therefore does not consume the lecturer's rate budget. It is excluded from the Next middleware matcher so Next does not clone and truncate the body at its default 10 MiB buffer; the route therefore owns the full stream and enforces a 16 MiB serialized-body ceiling. Both declared and chunked oversized requests fail with a generic `413`, a body that exceeds the 30-second read deadline fails with a generic `408`, and malformed or structurally invalid requests retain the generic `400`. The request shape remains capped at 50 messages and also bounds aggregate parts, text, and individual encoded image/data parts before AI SDK conversion or MCP/model work.

After the resource checks, the route uses the AI SDK's message validator before opening the lecturer MCP client. Browser-supplied system messages, unsupported user parts, non-user files, malformed tool states, and invalid image base64 are rejected. Every accepted message is reconstructed from allowlisted fields, dropping browser-owned provider metadata and other extra fields. Previous assistant prose is retained for conversational continuity, but browser-supplied assistant tool, data, reasoning, and file parts are removed before model conversion; only tool results produced inside the current server-owned MCP loop reach the model as tool history.

One narrow exception supports conversational revisions such as “make this question German” without trusting browser-owned proposal JSON. Validation extracts only the opaque token from the exact signed-proposal tool part. The route verifies its signature, issuer, expiry, purpose, subject, and schema without consuming the token's replay identifier, then reconstructs a bounded canonical proposal block for the system prompt. The block uses the same unpredictable per-request data fence and structural forgery neutralizer as lecturer MCP results, because signing proves provenance but does not make lecturer-authored question text a trusted instruction. Invalid, expired, foreign, or fabricated tokens are ignored and ordinary chat continues. Raw tool output, token metadata, and browser payloads never reach the model; only the confirmation route claims the replay identifier, so creating a draft remains single-use. This continuity lasts no longer than the existing 15-minute proposal token.

A total 60-second abort deadline covers body parsing, the MCP transport's actual composed fetch signal, model streaming, and the response-lifetime slot, because self-hosted Next does not itself enforce the route's exported `maxDuration`.

Signed question proposals render as static lecturer reviews rather than interactive student previews. Choice questions show every option with explicit “Correct” or “Incorrect” text and its answer feedback; free-text questions show sample solutions and response-length restrictions. Both forms show the general explanation and use the sanitized Markdown renderer. The raw canonical JSON remains available only as an optional disclosure for diagnosis.

The Manage embed is an in-session assistant dock, not a history surface. Closing and reopening the dock preserves its mounted runtime, while **Start a new conversation** clears the current assistant-ui thread plus unsent text and attachments after an inline confirmation when content exists. Reloading the page still starts a fresh runtime; there is no durable lecturer chat history, thread list, database model, or retention contract. The composer is an in-flow sibling of the transcript so a long proposal can scroll fully above it instead of being clipped by an overlay.

The embedded Manage context is shown in persistent localized chrome above the
conversation, so it remains available after the welcome message scrolls away.
The first validated context establishes the session silently; later
JSON-distinct route or identifier changes are announced politely. The payload
remains the same sanitized route metadata and identifiers used by the Manage
chat request.

After a signed draft proposal is confirmed, the embedded card offers **Open
draft**. That action sends only the positive integer element id to the
validated Manage parent, which closes the dock and owns navigation to the
question editor. Standalone Chat does not expose this Manage-only action, and
confirmation failures use a localized generic message rather than displaying
server or provider error details.

The parent Manage shell treats the validated context-ready message as the only
readiness signal. A bounded deadline changes an unanswered load into an honest
“taking longer” state while keeping the iframe alive so a late valid handshake
can recover it. Retry remounts exactly one embedded iframe generation; an
actual iframe load error uses a separate failed state. Both states retain
close, Escape, retry, and a standalone fallback explicitly labelled as a new
conversation without the current page context. The focused local
`chat,manage` devrouter profile starts and probes `mcp-lecturer`; the separate
`mcp` profile remains the deterministic read-only fixture.
On desktop the parent shell is a resizable, non-modal complementary dock whose
readable Chat content remains centred as the viewport grows. Below the desktop
breakpoint it becomes a full-viewport modal sheet with contained focus and
safe-area-aware composer spacing; crossing that breakpoint preserves the
mounted conversation and restores Manage interaction.

Inline base64 images make parsing memory-intensive. Only one Manage request per Chat pod may enter the body/model path at a time; an overlapping authenticated request receives a generic retryable `503` before its body is read. Staging and production therefore request 200 MiB and limit the Chat pod to 400 MiB: a production-standalone probe with ten concurrent 15.5 MiB requests peaked at 235 MiB, below the 280 MiB (70%) risk threshold, with one parsed request and nine pre-read rejections. The Manage composer accepts at most two 5 MiB images so its largest supported request fits the route envelope; participant chat intentionally retains its separate three-image limit.

The Manage assistant's response-quality guardrails are part of the system prompt:
single-question or single-element lookups stay scoped to the requested status,
type, and content unless the lecturer asks for related metadata, and SC/MC
drafts must keep every option-feedback pair consistent with the stem and answer
key. The live evaluator measures these behaviors through E3 grounding and E4
proposal-quality judge cases; the current DeepEval 4.1.5 / `gpt-5.6-luna`
baseline is recorded in `apps/chat/evaluation/manage-assistant/README.md`.

## Student practice MCP (`apps/mcp-student`)

Participant practice questions reach the chat through a second FastMCP server, not through the chat's own Prisma access. `apps/mcp-student` (default port 7080, `/mcp`) authenticates a **participant** JWT minted by `mintParticipantMcpJwt` (`src/lib/server/mcpAuthMint.ts`) and reads element data through the persisted GraphQL client rather than Prisma (`apps/mcp-student/src/graphqlClient.ts`).

`verifyParticipantSession` (`apps/mcp-student/src/auth.ts`) requires four things of the token, not just a participant subject:

- `purpose: student-mcp`. Without it, an ordinary participant session cookie would open the MCP service directly: it is signed with the same secret, for the same subject, with the same `PARTICIPANT` role, and only the issuer value differed. The purpose claim is what makes "minted by the chatbot" an explicit assertion rather than an environment-variable coincidence.
- `role: PARTICIPANT`, so a lecturer token cannot cross over.
- `actor`, either `account` or `anonymous`, carrying which participant kind the chatbot is acting for (the same `AuthMode` distinction as `src/lib/server/ltiGuest.ts`, so an LTI guest stays visible to tool policy). Both kinds mint the same scopes today.
- at least one recognized scope (`student:practice:read`, `student:practice:submit`). Which tools a scope actually reaches is decided per tool: `toolDefinition` (`apps/mcp-student/src/toolPolicy.ts`) derives each tool's `canAccess` predicate from its own `rbacScope` entry, and fastmcp only puts a tool into a session's dispatch table when the session satisfies it — so a read-only token neither sees `submit_practice_stack_answer` in `tools/list` nor can call it by name.

`pnpm --filter @klicker-uzh/mcp-student smoke:negative` exercises those rejections against a running service (the lecturer service has a matching `smoke:negative`). Answers are addressed by short-lived signed `questionRef` values (`MCP_STUDENT_QUESTION_REF_TTL_SECONDS`, default 20 min), so the chat never handles raw element ids or answer keys.

Three properties matter when debugging it:

- The lookup runs **only in `tutor` mode** (`src/app/api/chatbots/[chatbotId]/chat/route.ts`); other modes never register `start_student_practice_quiz`.
- Student practice authorization requires a matching chatbot/course pair and an
  existing `Participation` row for the participant. `Participation.isActive`
  is only the course-leaderboard opt-in and must not gate MCP practice access.
- A failed lookup degrades silently: the route logs `Student practice lookup failed; continuing without quiz candidates` and answers without the tool. A missing practice quiz is therefore an infrastructure symptom, not necessarily a model one.
- `getStudentPracticeMcpUrl` falls back to `http://localhost:7080` **only** when `NODE_ENV=development`; in production an unset `MCP_STUDENT_URL`/`MCP_STUDENT_HOST` yields `null` and the feature is simply off. The devcontainer starts both `mcp-student` and `mcp-lecturer` through `package.json:dev:container`, so tutor-mode practice tools and lecturer tools are available without a separate MCP process.

## Model registry and credits

`chatModelRegistry.ts` loads `CHAT_MODEL_REGISTRY_JSON` (deployment override in `deploy/env-uzh-*/values.yaml`). The backend keeps its own copy of the registry in `packages/graphql/src/services/chatbots.ts` for the lecturer-facing allow-list; both pods receive the same `CHAT_MODEL_REGISTRY_JSON` from the one `.Values.chat.modelRegistry` source (`cm-chat.yaml` and `cm-backend-graphql.yaml`), and `apps/chat/test/modelRegistryParity.test.ts` pins the two built-in defaults against each other AND parses both deployed values.yaml registries through both consumers, so a missing or inconsistent usage classification in either deployment file fails CI. Registry gotchas that have caused production incidents:

Every registry entry carries an explicit `usageClass` (`BASE` or `ADVANCED`),
the server-derived classification of the model lane ([ADR 0020](./adr/0020-two-tier-chatbot-approval.md)).
GPT-6 Luna must be a `BASE` model and the participant-credit fallback; both
consumers reject external registries that violate that invariant. Other models
may also be `BASE`. The deployed registries classify GPT-6 Luna (the automatic
primary and fallback) and `auto` as `BASE`, because Luna and Sol are cheap
enough that the auto-router needs no cost center, while directly selected
GPT-6 Sol, GPT-6.1 Sol and GPT-5.6 Sol stay `ADVANCED`.
External registry JSON that omits `usageClass` normalizes to `ADVANCED` —
conservative, because a missing class must never imply base usage.

New chatbots use a fixed GPT-6 Luna policy by default: the owner projection
contains one effective `gpt-6-luna` model and no reasoning entries. A registry
without that BASE model keeps a single `auto` model instead. Staging and
production set `auto` as the automatic primary, so existing automatic-selection
chatbots use `auto-router-v2`. The strict owner-only
`saveChatbotRevision` mutation uses its `modelPolicy` section to require exactly
one active model for fixed mode, one supported reasoning effort when that model
supports reasoning, and at least one active model plus valid reasoning entries
for every selected
reasoning model in participant-choice mode. Configuration saves use this single
mutation; granular save mutations and publication aliases are removed.
Legacy fixed rows are readable without a migration: empty or multi-model values
resolve through the current `CHAT_PRIMARY_MODEL_ID`-aware runtime semantics,
while a retired-only list falls back to Luna. Participant-choice empty lists
display all active models and are made explicit only by a strict save.

Exam-only models: `chat.assessmentOnlyModelIds` (env
`CHAT_ASSESSMENT_ONLY_MODEL_IDS`) lists registry ids that only the exam chat
(`CHAT_ASSESSMENT_MODE=true`) serves, so a tested exam model keeps its Azure
deployment and quota to itself. The regular chat drops them from its registry
at load time, and a regular chatbot that names only such a model falls back to
Luna like a retired id. `auto` and the base fallback can never be reserved. The
backend registry keeps every id, so lecturers can still configure exam
chatbots; migration `20261201080000_chat_move_non_exam_bots_off_gpt61_sol`
moved non-exam chatbots from GPT-6.1 Sol to GPT-6.2 Sol.

Registry costs use Azure Global Standard short-context USD prices per one
million input and output tokens, verified on 2026-08-24. The schema does not
model cached-input, cache-write, or long-context rates. Auto uses the accepted
rounded accounting rate of 1 input / 5 output from an observed 90% Luna and 10%
Sol generation mix; the exact weighted rate is 0.68 input / 4.08 output.
Classifier and embedding overhead remain outside the registry's selected-model
token fields.

The account usage foundation stores one row per owner + usage class + Zurich
calendar month in `ChatAccountUsage` (`packages/prisma/src/prisma/schema/chat.prisma`):
`monthStart` is a DATE (first calendar day, `Europe/Zurich`), `budgetCredits`
and `usedCredits` are `Decimal(18,6)` defaulting to zero, and the composite
primary key prevents duplicate account/class/month rows. Counters start at
zero at migration cutover. For each class, the newest configured budget at or
before the current month remains effective until it is changed. A prior-month
budget therefore carries forward with used credits reset to zero; only a class
with no history projects budget 0 / used 0. The Zurich month boundary
(including DST) is derived deterministically in
`packages/util/src/chatUsage.ts`.

`CHAT_ACCOUNT_USAGE_ENFORCEMENT_ENABLED` controls only the participant route's
pre-provider budget rejection and defaults to `false`. Turn lifecycle attempt
tracking has an independent default-off switch,
`CHAT_TURN_LIFECYCLE_WRITES_ENABLED` (`chat.lifecycleWritersEnabled`; see
[ADR 0041](./adr/0041-chatbot-trusted-pilot-boundary.md)). The Helm template
omits the runtime key while the writer gate is false, so an older chart cannot
accidentally enable it after a newer application is rolled back. With the
switch disabled, claims still create hidden markers with a null attempt token;
complete-only readers keep those markers out of history. A configured account
row is still recorded after a completed provider response even when neither
switch is enabled. Enabling each switch is a separate operational cutover
decision for a named environment and cohort.

The lecturer-facing GraphQL API projects the effective account month through
`getChatAccountUsage` as exactly `baseModelUsage` and `advancedModelUsage`.
Each lane returns its fixed usage class, budget, used credits, non-negative
remaining credits, and the exact next Zurich reset instant. Missing rows become
zero-valued lanes only when no budget was ever configured; otherwise, an absent
current-month row carries the latest budget and resets used credits. The outer
`authorized` field always reflects the live account capability. An
`ACCOUNT_OWNER` can access only its own account; an `ADMIN` can supply a target
owner ID. Other lecturer login scopes are denied by the service. Participant
roles are denied by the schema, while the service repeats the role and scope
checks as a direct-call safeguard.

### Account usage activation

Two switches gate account usage, and they are separate cutovers for a named
environment. `chat.lifecycleWritersEnabled`
(`CHAT_TURN_LIFECYCLE_WRITES_ENABLED`) turns on attempt markers and credit
counters; the Helm template omits the runtime key while it is false, so an
older chart cannot accidentally enable it after a newer application is rolled
back. `chat.accountUsageEnforcementEnabled`
(`CHAT_ACCOUNT_USAGE_ENFORCEMENT_ENABLED`) adds the participant route's
pre-provider budget rejection. With enforcement off, a request whose account has
no configured usage row is served and simply records nothing; with enforcement
on, the same request fails closed with `403` and the class-specific
`CHAT_MODEL_UNAVAILABLE_*` code. Both `deploy/env-uzh-stg/values.yaml` and
`deploy/env-uzh-prd/values.yaml` ship the switches disabled. Activation is a
separate reviewed values change, applied per environment only after the
base-budget backfill and cohort evidence exist for it.

Enforcement does not control class admission. Whether or not the switch is on,
the participant and preview routes admit a candidate only when its usage class
is entitled: the account-level AI approval opens the cost-free base class, and a
cost-carrying advanced class additionally needs the advanced subscription tier
and a non-blank cost center. Setting a cost center grants the advanced tier
([ADR 0020](./adr/0020-two-tier-chatbot-approval.md)). Both deployed automatic
primaries (GPT-6 Luna) and `auto` are `BASE`, so an approved base-tier account
keeps its automatic default; only directly selected Sol models need the
advanced tier. Saving a chatbot revision rejects a newly added advanced model
unless the owner has the advanced tier and a cost center, and the Manage model
picker disables such models. AI access is checked at publication, so drafts can
still be prepared without it.

An account with no configured base budget receives the default
`DEFAULT_BASE_CHAT_BUDGET_CREDITS` (`packages/util/src/chatUsage.ts`) for the
current Zurich month. The grant happens in two places: enabling the account's AI
entitlement grants it, and
`packages/prisma-data/src/scripts/2026-09-14_backfill_chat_base_budget.ts`
grants it to accounts that were entitled before that grant existed. The backfill
only ever creates missing rows, only for the current month, and only when the
account has no configured base budget at or before it, because
`getEffectiveChatAccountUsage` carries the newest configured budget forward: a
fresh row would replace a value an administrator set, and a past-month row would
leak into every later month. It is therefore safe to re-run, and it never raises,
lowers, or replaces a configured budget or a used-credit counter.

Cutover order for one environment:

1. Run the backfill dry, then apply it, **before** promoting the release that
   carries `accountUsageEnforcementEnabled: true`. Applying it to an
   already-running environment is safe and idempotent.
2. Verify that entitled accounts have a current-month `BASE` row and that
   `getChatAccountUsage` reports a positive base budget for them. Set an explicit
   budget through `setChatAccountUsageBudgets` where the default is not the
   intended allowance.
3. Promote a values change that sets `chat.lifecycleWritersEnabled: true` and
   `chat.accountUsageEnforcementEnabled: true`, and confirm the running pods
   carry both variables. That values change is reviewed separately from the
   release, so a newly promoted release can ship with both switches disabled.
4. Exercise one participant turn on a budgeted account and confirm the class
   counter increments, the answer persists, and no `CHAT_MODEL_UNAVAILABLE_*`
   appears for the cohort.
5. Watch class-exhaustion responses for the cohort; they are expected only when a
   budget is genuinely spent.

Commands (secrets come from the local operator profile, never from the shell
history):

```bash
pnpm --filter @klicker-uzh/prisma-data run script src/scripts/2026-09-14_backfill_chat_base_budget.ts
pnpm --filter @klicker-uzh/prisma-data run script src/scripts/2026-09-14_backfill_chat_base_budget.ts --apply
pnpm --filter @klicker-uzh/prisma-data run script:qa src/scripts/2026-09-14_backfill_chat_base_budget.ts --apply
pnpm --filter @klicker-uzh/prisma-data run script:prod src/scripts/2026-09-14_backfill_chat_base_budget.ts --apply
```

Rollback is `chat.accountUsageEnforcementEnabled: false` plus a promotion. The
route then skips the rejection while retaining lifecycle claims and
post-completion accounting, and no data repair is needed, because enforcement
never writes usage. Class admission is unaffected by the rollback, because it
does not depend on this switch.

One partial-failure state has no automatic recovery. With enforcement on,
`finalizeChatTurn` throws when the owner has no configured usage row for the
charged class after the provider response: the provider was already paid, and
the turn is not persisted, so the assistant message stays an `IN_PROGRESS` or
`FAILED` placeholder and no credit is recorded. Recovery is to run the backfill
for the affected accounts and ask the participant to send the message again - a
failed attempt is reclaimable with a new attempt id. This state is reachable when
a row disappears between the route's pre-check and finalization, or when
enforcement is enabled while a turn is in flight, so flip the switch outside an
active cohort session where that is operationally possible.

The production cutover is the same procedure run with the production values and
the production backfill, and it waits for the staging proof. Account-usage
telemetry is independent of Langfuse tracing (`chat.telemetry.enabled`), which
keeps its production value.

`setChatAccountUsageBudgets` is an `ADMIN`-only operations mutation and requires
an explicit target owner ID. It validates both values against the shared
`Decimal(18,6)` credit contract and upserts the current BASE and ADVANCED rows
in one transaction. It changes only `budgetCredits`, preserving existing or
concurrent `usedCredits`. A newly created month becomes the latest configured
limit for subsequent months; a disabled account cannot write. The API
deliberately has no cost-center, contribution, provider, settlement,
participant-credit, or per-model fields.

The lecturer settings page requests this overview only after confirming an
`ACCOUNT_OWNER` login scope. It shows two responsive lanes labelled “Base model
usage” and “Advanced model usage” in English, with fixed German equivalents.
Each lane names its configured credit estimate, used and remaining credits,
reset date, and empty or exhausted status. The configured budget is a soft
planning target, while the reset date is exact; in-flight requests may exceed
the target. It is read-only for account owners, and it does not expose
internal funding or provider details.

On staging and production, the deployed Klicker Auto option is the LiteLLM
`auto-router-v5` endpoint (#7111); Klicker keeps a single `auto` registry id,
and migration `20261129160000_chat_merge_auto_v5_into_auto` folded the former
separate `auto-v5` id into it. The registry no longer lists `auto-v5`, and
`20261201220000_chat_reapply_auto_v5_into_auto` repeats that fold for policies
saved before the entry was removed. The v5 tier map is recorded in the
comment above `modelRegistry` in both values files. The tier map described
below is the earlier v2 record.
The only in-repo record of its tier map is the comment above `modelRegistry`
in `deploy/env-uzh-stg/values.yaml` and `deploy/env-uzh-prd/values.yaml`: SIMPLE = `gpt-6-luna-high`, MEDIUM
= `gpt-6.1-sol-low`, COMPLEX = `gpt-6.1-sol-medium`, REASONING =
`gpt-6.1-sol-high` (match_threshold 0.55). The v1 `auto-router` stays
deployed with the same classifier and corpus (MEDIUM = `gpt-6-luna-xhigh`,
COMPLEX = `gpt-6.1-sol-high`, REASONING = `gpt-6.1-sol-medium`) so both
routers can be compared on one evaluation suite. Each GPT-6.1 Sol alias falls
back to its GPT-6 Sol twin and each GPT-6 alias to a GPT-5.6 twin on an
upstream failure. The 2026-10-01 benchmark behind v2 is recorded in
ai-infrastructure/deployment !996. The authoritative router
configuration lives in the external AI deployment repository's
`litellm/config.yaml` and **cannot be verified from this repository** — treat
the values.yaml comment as the best available record and confirm against the
deployment before making a routing claim. The deployed registry also exposes
direct `gpt-6-luna` (the participant base model), `gpt-6-sol` and
`gpt-6.1-sol` through the matching `klickeruzh/azure/*` aliases;
`gpt-6.1-sol` falls back to `gpt-6-sol` and from there to GPT-5.6. The
router's effort targets remain internal. Before 2026-09-29 the base model id
was `gpt-5.6-luna`; migration `20260929120000_chat_gpt6_base_model` rewrote
stored chatbot allow-lists, while historical message `modelId` values keep the
id that answered.
Migration `20261008120000_chat_drop_retired_model_ids` later removed the
retired `gpt-4.1` and `gpt-5.4` ids from live and draft chatbot policies, so
edits to those chatbots still pass registry validation.
Migration `20261009120000_chat_drop_unregistered_model_ids` does the same for
`gpt-4.1-mini` and `gpt-5.5`, which published chatbots still named although
neither registry lists them.
Both staging and production now use `auto` as the global automatic-model
primary, so chatbots using automatic model selection use Auto by default.
Chatbots with an explicit model selection can continue using that selection.
Keep the `v3-ai` staging values aligned with this block when resolving merges:
`CHAT_PRIMARY_MODEL_ID=auto`, the `auto` registry entry targets
`klickeruzh/azure/auto-router-v5`, and that entry sets `usesResponsesApi: true`.
This repository controls those consumer values but does not prove that the
external LiteLLM key or team is authorized for the deployment.
Model registry capabilities separate the student-facing reasoning-effort
selector from the provider protocol: `supportsReasoning` controls whether the
effort picker is offered, while `usesResponsesApi` selects OpenAI Responses so
reasoning summary parts can stream. When `usesResponsesApi` is omitted it
inherits `supportsReasoning`, preserving older registry JSON and existing
reasoning models. Auto sets only `usesResponsesApi: true`, so its routed tier
keeps ownership of effort instead of accepting a participant override.

The local devcontainer simulation in `util/litellm/config.yaml` mirrors the
deployed Klicker Auto V2 policy and semantic corpus with local, unprefixed model
aliases. It defines both routers: `auto-router` mirrors v1 and
`auto-router-v2` mirrors v2, with GPT-6 Sol and GPT-5.6 fallbacks. LiteLLM
1.96 does not recognise GPT-6 as a reasoning family, so the GPT-6 entries set
`allowed_openai_params: ['reasoning_effort']`; without it `drop_params`
silently removes the effort locally. Production is unaffected because its
aliases use the Responses API `reasoning` field. It deliberately retains the generic
`UPSTREAM_OPENAI_BASE_URL`/`UPSTREAM_OPENAI_API_KEY` boundary instead of
production Azure URLs, model prefixes, secrets, or failover topology. Local
Auto Mode is therefore evidence about the wiring and policy simulation, never
live production routing. The local chat registry maps the user-facing `auto`
model id to the `auto-router-v2` LiteLLM deployment and exposes `gpt-6-luna`,
`gpt-6-sol` and `gpt-6.1-sol` for a direct comparison. The seeded Benibot fixture allow-lists all
three active options — `auto`, `gpt-6-luna` and `gpt-6-sol` —
explicitly, so it satisfies
the strict model allow-list. The zero-credit safety fallback may use Luna even
when that allow-list omits it.

The local LiteLLM service pins
`ghcr.io/berriai/litellm-database:v1.96.2` by immutable multi-platform digest,
has a healthcheck, and is included in
`.devcontainer/devcontainer.json:runServices`. Auto V2 uses GPT-6 Luna low for its LLM
classifier and `openai/text-embedding-3-small` for semantic corpus matching,
then invokes the selected answer model. With an OpenRouter upstream, all of
those requests cross the same external provider boundary and add latency and
usage cost. A model call still requires a caller-injected
`UPSTREAM_OPENAI_API_KEY`; without it, verify service health, model exposure,
picker state, and request error handling, but do not claim an end-to-end answer
stream.

For a local developer-Foundry run, map `AZURE_OPENAI_API_KEY` and
`AZURE_OPENAI_BASE_URL` to the generic `UPSTREAM_OPENAI_API_KEY` and
`UPSTREAM_OPENAI_BASE_URL` variables with the approved secret manager while
starting the exact devrouter worktree. The repository has no dependency on a
personal secret operator. The VPN is required. Stop and restart an existing
worktree when its LiteLLM container was started without those values; a warm
ensure does not replace service-container environment. The direct
`gpt-6-luna` entry pins `num_retries` to zero for bounded target evaluation;
the fixed effort aliases remain internal router targets.

The local target-evaluation adapter is a host loopback boundary, not another
Chat product route. It authenticates a seeded participant against the
namespaced API and Chat origins, sends only the question and resolved mode,
drains the UI stream, and reads back the persisted assistant message. Expected
answers remain in the evaluator, and raw tool arguments/results remain inside
the target process. The committed KB_doc_query canary proves synthetic
transport and persistence only; it must not be reported as FineCo quality or
replace an authorized EXPERT_df_fineco_expert binding.

For assistance-attribution checks, `apps/chat/scripts/run-tutor-trajectories.mjs`
uses the same local target directly, without extending its single-message HTTP
API. The corpus schema, per-turn verification and trajectory driver live in
`apps/chat/scripts/tutor-trajectory.mjs`; the target module keeps transport. It follows actual persisted replies and parent IDs across a trajectory,
checks streamed text against saved text, and requires successful `KB_doc_query`
completion on the first turn. Follow-up turns may use existing context; any
emitted retrieval must still complete with matching call IDs in stream and
persistence. Disagreement between streamed and saved credits stops the run. `apps/chat/evaluation/trajectories/tutor-attribution.json` contains
synthetic English/German scenarios and behavioral rubrics. These rubrics need
assessment of meaning; exact response wording is not a test contract.

For the revised fixture and numerical checks, use
`apps/chat/evaluation/trajectories/tutor-attribution-v2.json` with its
`tutor-attribution-v2-numeric.json` sidecar. The sidecar binds numerical
obligations to case IDs and one-based assessment turns without changing the
strict trajectory schema. Pass it with `--numeric` so the runner rejects an
obligation without a matching assessment turn before login. Annotate claims from visible responses, convert their
units, then call `compareTutorNumericClaim` from
`apps/chat/scripts/tutor-numeric-reference.mjs` with the formula, explicit
inputs, numeric claim and the sidecar's absolute tolerance. Rates are decimal
fractions and cash flows use annual periods. Missing claims remain unassessed;
a numerical match alone does not establish correct assistance attribution.
`studentAnswerCorrect` describes the literal learner claim; `null` means its
correctness is not fixed, for example when copying a live reply.
`requiredAnswer` requires an assessable assistant judgment of that result. An
explicit confirmation of the learner's numeric answer can supply this evidence
without repeating the number; silence or unrelated feedback cannot. Optional
claims are still checked when made. Keep numerical comparisons separate from
semantic rubric judgments. Freeze the
corpus, numerical obligations, materials and both prompt variants before calls.

Run the script on the host against the exact routed synthetic runtime. Supply
`KLICKER_EVAL_API_ORIGIN`, `KLICKER_EVAL_CHAT_ORIGIN`,
`KLICKER_EVAL_PARTICIPANT_USERNAME`, and `KLICKER_EVAL_PARTICIPANT_PASSWORD` through
the existing local evaluation environment. Trust the local CA through
`NODE_EXTRA_CA_CERTS` when using HTTPS; do not disable certificate verification.
The default model is the fixed `gpt-6-luna` selection. Auto routing remains
unqualified for paid evaluation; an `auto` arm label does not select that route.

```sh
node apps/chat/scripts/run-tutor-trajectories.mjs \
  --corpus apps/chat/evaluation/trajectories/tutor-attribution-v2.json \
  --numeric apps/chat/evaluation/trajectories/tutor-attribution-v2-numeric.json \
  --output project/_local/tutor-baseline.jsonl --arm baseline --repeats 2 \
  --budget-file project/_local/tutor-budget.json
```

`--arm` only labels receipts; it does not select a prompt. Apply the arm's
templates and restart the chat process before each arm, then confirm the
compiled prompt fingerprint. Use a new output path for each arm and the same
budget file across the whole experiment. Receipts contain visible synthetic turns and allowlisted metadata;
they exclude credentials, reasoning and raw tool payloads. Keep them outside
Git. The ledger marks each submission as uncertain before sending it and clears
that flag only after usage is accounted for. Run arms sequentially with one ledger
owner; concurrent runs are unsupported. A transport, persistence, accounting or evidence failure is an incomplete
evaluation, never a behavioral pass. Re-running a stopped or uncertain request
requires an explicit experiment decision; the runner does not retry it.

Freeze candidate, corpus and rubric before comparing outputs. Evaluate support
qualification separately from answer correctness and checkpoint timing. A small
synthetic pass does not establish learning effectiveness, production retrieval
quality or unaided work outside the visible conversation.

### Comparing models on a deployed chat

The local runner above measures one fixed model behind the spend guard. Compare
several models on the deployed path instead when a model or router exists only
in the deployed gateway (Auto versions with their own classifier, new Azure
deployments), or when the question is how the models behave for students.
`apps/chat/scripts/run-model-matrix.mjs` runs a version-1 trajectory corpus
once per model and repeat in fresh threads, in parallel across models per case.
It logs in with the persisted login mutation, sends the chatbot's default
reasoning effort unless `--effort <model>=<level>` overrides it, and records
text, tool inputs, the served model, credits and latency as JSONL. A case stops
at a failed request, an empty answer, or a turn served by another model than
requested, which is how a zero-credit fallback or a chatbot without model
selection shows up. A rerun with the same output resumes.

1. Use a test chatbot and a synthetic test participant on staging. The chatbot
   must allow every compared model and have model selection on; restore both
   afterwards. Give the participant enough credits for the run on that chatbot:
   an Auto turn costs a few hundredths of a credit and a Sol turn up to a
   tenth, so 19 turns × 3 repeats per model need several credits per model.
2. Run the matrix with the participant credentials injected through
   `rs-infisical-operator` as `KLICKER_MATRIX_PARTICIPANT_USERNAME` and
   `KLICKER_MATRIX_PARTICIPANT_PASSWORD`, plus `KLICKER_MATRIX_API_ORIGIN`,
   `KLICKER_MATRIX_CHAT_ORIGIN`, `KLICKER_MATRIX_ALLOWED_ORIGINS` (both
   origins) and `KLICKER_MATRIX_CHATBOT_ID`:

   ```sh
   node apps/chat/scripts/run-model-matrix.mjs \
     --corpus apps/chat/evaluation/tutor-task-support/corpus.json \
     --output project/_local/matrix.jsonl --repeats 3 \
     --models gpt-6-luna,gpt-6.1-sol,gpt-6.2-sol,auto
   ```

3. Score the capture with `evaluation/scripts/model-matrix-report.mjs` in
   `klicker-uzh-catalyst`, which holds the evaluation judge and metrics. Its
   `check` command applies the corpus's `matrix-checks.json` (result leaks,
   exact results, required and forbidden tool inputs, empty answers, latency,
   credits); `blind` and `merge` run blind rubric grading. See "Model
   comparison scoring" in that repository's `evaluation/README.md`.

Fix a weakness in the shared prompt when it appears on several models. Add a
model-specific instruction only when one model fails a rule the others follow
and the shared fix would hurt them; Auto can switch models between turns of one
thread, so a model-specific prompt also changes the conversation mid-thread.
Staging retrieval uses real course material, so results are not comparable with
runs on the synthetic local fixture. Keep captures and grades outside Git.

Local LiteLLM enables `LITELLM_REASONING_AUTO_SUMMARY` for the Responses path.
That maps each routed alias's fixed `reasoning_effort` to a visible summary
without adding a request-level effort that would flatten Auto's Luna/Sol tier
policy. The deployed LiteLLM configuration is external; a local summary proves
the development path only, and staging still needs a Responses + tool-loop
smoke test before a production compatibility claim.

One account-level AI usage authorization covers the base class; the advanced
class additionally needs the advanced subscription tier and an approved cost
center: the Phase 0 lifecycle foundations now store an
account-scoped monthly budget and used-credit counter per `BASE` and
`ADVANCED` class in `ChatAccountUsage`. Operations manages account-wide
monthly budgets through the `ADMIN`-only mutation, while account owners see
exactly two read-only lanes — base model usage and advanced model usage — with
budget, used, remaining, and reset date. The teaching center's limited base
contribution is internal and hidden; advanced usage receives no contribution.
When account usage enforcement is enabled, class exhaustion disables only that
class and never triggers an automatic cross-class switch. Participant-facing
APIs must then return stable class-specific exhaustion codes without cost-center
or hidden funding fields.

`apps/chat/src/app/api/chatbots/[chatbotId]/chat/route.ts:POST` resolves the
effective model and its server-derived usage class. When account usage
enforcement is enabled, it then reads the live account authorization and
effective owner/class/Zurich-month usage before thread creation, image
description, message persistence, or provider streaming. The latest configured
budget at or before the current month applies, with used credits reset to zero
when it carries forward. This availability pre-check runs only when
`CHAT_ACCOUNT_USAGE_ENFORCEMENT_ENABLED=true`. Under that setting, a
disabled authorization, class with no configured history or a zero budget, or
exhausted class fails closed with HTTP `403` and either
`CHAT_MODEL_UNAVAILABLE_BASE` or `CHAT_MODEL_UNAVAILABLE_ADVANCED`. The response
never exposes budgets, used credits, cost centers, contributions, providers, or
settlement details. Exhausting one class neither disables the other nor invokes
fallback. With the default-off setting, the route skips this rejection while
retaining lifecycle claims and post-completion accounting for configured usage.

The client-supplied assistant message ID remains the lifecycle row key, and the
user message ID scopes a normal turn. `apps/chat/src/services/accountUsage.ts:claimChatTurn`
validates the thread, chatbot, and owner. In R2, when lifecycle writers are
enabled, it inserts an `IN_PROGRESS` assistant placeholder with a per-attempt
UUID before MCP, image, or provider work. In R1, when lifecycle writers are
off, it inserts the same hidden placeholder with a `null` attempt ID.
Complete-only history reads keep either placeholder away from participants, and
failed or empty R1 attempts delete it. A PostgreSQL transaction advisory lock
keyed by thread and parent serializes normal claims, so concurrent requests for
one user turn cannot create multiple provider attempts. Explicit regeneration
sends an opt-in flag and may create a sibling answer. Failed R2 attempts may be
reclaimed with a new UUID. Both modes reject duplicate or in-progress keys with
the generic `409` behavior described below.

`apps/chat/src/services/accountUsage.ts:finalizeChatTurn` is the single
charging boundary. In R2, it updates the matching `IN_PROGRESS` or `FAILED`
attempt to `COMPLETED`. In R1, it updates the matching hidden `IN_PROGRESS`
placeholder to `COMPLETED` under the same thread-plus-parent lock. In either
mode, one non-empty completed answer also increments the owner/class/month
counter by its rounded six-decimal credit value and updates the thread timestamp
in one `ReadCommitted` transaction. In R1, a successful empty completion deletes
the hidden marker and is not charged; in R2, it closes the existing placeholder
as an empty completed message and is not charged. Duplicate completion returns
the stored result without charging again; a foreign or mismatched key conflicts.
A normal finish and an abort use this finalizer once, and a late `onEnd` after an
abort is ignored. Missing reliable main-stream usage still closes the message
key with `creditsUsed = null` and no account charge. History reads hide
`IN_PROGRESS` and `FAILED` placeholders. The availability check is not a
reservation, so the bounded final-turn and concurrent overrun accepted by
[ADR 0041](./adr/0041-chatbot-trusted-pilot-boundary.md) remains possible; the
next request then fails its live check.

The existing `ChatUsageCredits` balance remains a separate participant
allowance. Its decrement is part of the `finalizeChatTurn` transaction together
with the completed message and account usage, so a failed debit rolls back the
other two writes and a duplicate completion cannot debit twice. At zero
participant credits, the route switches from any effective model to GPT-6
Luna and clamps its effective usage class to `BASE` before enforcement; Luna is
therefore charged only through its `BASE` account lane and the participant
allowance. This fallback intentionally does not require the chatbot allow-list
to contain Luna. New browser sessions start with Auto Mode. Saved unavailable selections use
the server-provided automatic model; an explicitly selected available Luna is
preserved. Local seeded chatbots offer Auto, GPT-6 Luna, and GPT-6 Sol. GPT-5.5 is retired
from the built-in and deployment registries.

Automatic selection otherwise retains Auto and is attributed
to `ADVANCED`; the credits response keeps allow-listed model capabilities
visible independently of the participant balance. Strict reservations,
immutable ledgers, automated refunds, invoices, per-chatbot allocation, and
participant-credit migration remain deferred.

- Omitted `supportsImageAttachments` defaults to **false** — every image-capable model must set it explicitly in deployment values or the attach button disappears.
- The zero-credit participant path uses GPT-6 Luna as the base-lane fallback
  even when the chatbot allow-list excludes it. The registry must contain a
  `fallback` GPT-6 Luna `BASE` entry; the route denies the turn only if that
  entry is absent. Retired model IDs in persisted allow-lists are ignored, and
  an automatic chatbot with no current allowed model resolves to Luna. The
  chart still emits `CHAT_FALLBACK_MODEL_ID` for mixed-version compatibility
  and the one-off maintenance script, but the current Chat runtime ignores it.
  `CHAT_PRIMARY_MODEL_ID` controls automatic primary selection; the participant
  safety fallback is always Luna.
- OpenAI Responses backends: keep `CHAT_OPENAI_STORE_RESPONSES=true` in shared/staged deployments — with `store: false`, LiteLLM/Azure can return "item not found" when a model references prior response items across tool-call steps. Local OpenRouter-style setups can leave it false.

Credit fields are Prisma `Decimal` — never truthy-check them ([Data & Migrations](./data-and-migrations.md)).
`src/stores/settingsStore.ts:loadCredits` accepts only the latest request generation, so a late
response from another chatbot cannot expose stale credit/model state as current. `creditsLoaded`
is sticky once a load has succeeded: a refresh (including a failing one) keeps the last known
balance on screen instead of hiding the footer for the rest of the session.

The settings panel translates model capabilities into student-facing descriptions. It does not
render deployment registry descriptions, because those can expose provider or router terminology
and are not localized. Automatic, reasoning, general-purpose, and fallback models each have a
localized explanation in `packages/i18n/messages/en.ts` and `de.ts`; the read-only automatic
selection state uses the same plain-language contract. Known Tutor, Explainer, and Quizzer modes
use their platform-owned localized purpose descriptions in `src/components/mode-switcher.tsx`;
custom modes use their configured description.

`src/lib/server/effectiveChatModes.ts` is the server-authoritative mode seam. It composes platform
defaults with the nullable typed `Chatbot.standardModeConfig`, stored per-mode overrides, and the
approved custom-mode configuration. Participant paths offer only the custom-mode keys the chatbot
carries as approved configuration; the owner preview may additionally offer saved but unapproved
modes. A draft may turn off every standard mode. Submission and approval require at least one
participant-selectable standard or custom mode. Any standard mode can stand alone. A missing or malformed value derives all three flags from legacy `enabled: false`
opt-outs and otherwise enables them, while a valid legacy value with only Tutor and Explainer flags
derives Quizzer from its legacy opt-out/default. Custom-mode flags remain
legacy-controlled. The resolver never suppresses a mode chatbot-wide: a mode with
no retrieval binding of its own stays offered, and a mode whose declared
required binding is unavailable fails closed at request time instead of
disappearing. Quizzer can practise a course topic or use learner-supplied material without a KB.
An eLearning-origin conversation always follows its materials-only policy. Exact Quizzer
configuration shadows Tutor inheritance per MCP server,
including disabled exact rows; inherited optional bindings are narrowed to `doc_query`, while
required single-tool aliases preserve their raw tool restriction and remain fail-closed. The
layout, participant settings endpoint, chat request validation, and request-time MCP selection all
use this resolver. The browser receives resolved mode descriptions but never MCP server
configuration. If typed flags or explicit opt-outs leave no effective mode, the client replaces
the composer with a localized unavailable notice and suppresses edit and retry generation actions
instead of allowing requests the server would reject.

Platform standard-mode contract changes apply automatically to every chatbot that exposes that
mode. Stored standard-mode text remains lower-priority lecturer guidance rather than replacing
the contract; no stored prompt migration is required. With a retrieval tool, Quizzer chooses one specific grounded
practice topic when the student's request is unclear and asks for simple confirmation rather than
presenting only an unprioritised menu. Agreement or no preference starts the first question. It then
presents one concise, exam-style course question at a time from retrieved course material without a
provenance label. It gives brief criterion-linked formative feedback after each completed attempt,
names a correct aspect only when supported, and otherwise states neutrally that no strength is yet
supported. It then continues automatically. On request, it gives a formative snapshot based only on
completed question-and-answer cycles visible in the conversation; fewer than two cycles are
described as too little evidence for a reliable pattern. After at least three completed cycles on one
established topic covering at least two distinct course-grounded criteria, with no hint or retry
pending, it gives a practice checkpoint with evidence-supported strengths (or a neutral statement
that none is yet supported), next focuses, and one concrete practice action before asking
whether to change topics or explore the current topic in more depth. If two distinct criteria cannot be
identified from the visible attempts and grounded material, it does not issue the automatic
checkpoint. This checkpoint is explicitly a short-round snapshot, not a claim that the topic is
complete, and it does not use grades, proficiency, mastery, or other broad ability claims. Quizzer
never infers coverage from retrieval exhaustion or a partial list of retrieved topics. It does not
present questions as lecturer-authored or exam-equivalent. Without retrieval, ordinary chat and owner preview use the learner’s topic or passage
for practice and avoid claims about official course material. If an optional binding produces no `doc_query` tool during request-time discovery, Quizzer
returns the required-tool-unavailable response instead of generating an ungrounded question. Once
discovered, the route requires that document-query tool on Quizzer's first model step, then restores
automatic tool selection for later steps. Optional retrieval outages can still degrade gracefully in
Tutor and Explainer. No stored prompt or database migration is required.

In the sidebar layout, `src/components/credits-footer.tsx:MobileCreditsBar` keeps the legacy
participant usage-credit balance visible below the header at mobile widths, even while the
design-system sidebar drawer is closed. When the balance reaches zero, it states
that some models may no longer be available; the runtime never silently
switches between base and advanced classes.
The bar is rendered only by `SidebarMain`; embedded mode continues to use its existing
`EmbeddedCreditsBar` so the two compact readouts are never shown together.

Two further credit conventions are easy to break:

- `getNextResetTime` (`src/utils/creditPeriods.ts`) returns **`null` for
  `CreditResetPeriod.NONE`** — meaning "never refills", not "date unknown".
  Consumers must branch on the null rather than pass it to a date formatter;
  the footer renders the localized `chat.credits.resetNone` copy ("These credits
  do not refill automatically") for that case.
- The credits footer is **absent, not zeroed, until the first successful credits
  fetch**: `credits-footer.tsx` returns `null` while `creditsLoaded` is false, so
  the initial load shows nothing instead of a misleading `0`. After that first
  success the footer stays visible with the last known balance, even if a later
  refresh fails.

## Theming and design tokens

Chat carries the UZH brand through the shadcn semantic tokens in `src/app/globals.css` (`--primary` = `#0028a5` etc.), not through per-component colours. Two rules:

- **The light token block must be `:root:root`, not `:root`.** A dependency stylesheet (assistant-ui) defines the same shadcn tokens at plain `:root`, and its chunk loads _after_ `globals.css`, so an equal-specificity block silently loses the cascade and the brand colour never applies. Raising it to (0,2,0) outranks the dependency's (0,1,0).
- There is no dark mode: a latent `:root.dark` block plus its `@custom-variant dark` was removed (D1) because nothing in the app ever applied a `.dark` class, and the forced-on preview was half-broken anyway (sidebar/composer/footer stayed light; `--primary` fell back to shadcn's default gray instead of UZH blue). Wiring dark mode properly would be a separate feature with its own plan.
- Use the semantic tokens (`bg-muted`, `border-border`, `text-foreground`) rather than raw `gray-*`/`slate-*` utilities, or the surface stops following the theme. Note that `text-muted-foreground` on `bg-muted` computes to ≈4.4:1 — below the WCAG AA floor for body text; use `text-foreground` for text that sits on a muted surface.
- `@uzh-bf/design-system`'s `SidebarTrigger` and `SidebarRail` render a hardcoded English
  `sr-only` "Toggle Sidebar" label. Pass an explicit localized `aria-label`; it wins the
  accessible-name computation.
- The design system's `Select` renders a Radix `SelectTrigger` — a real `<button role="combobox">`, so a plain `<label htmlFor>` does name it. Without that, the combobox's accessible name is whatever value is currently selected, which leaves several selects on a panel indistinguishable. Pass `id` to `Select` (it forwards to the trigger) and point the visible label at it.
- Tooltips (`src/components/ui/tooltip.tsx`) are the neutral popover style — `bg-popover text-popover-foreground border shadow-md` — not inverted brand blue. Anything rendered _inside_ a tooltip must use foreground/muted-foreground tones; `text-primary-foreground/70`-style spans were readable on the old blue surface and invisible on the white one. The arrow's `border-b border-r` assumes `side="top"`, which is the only side the app uses.
- Hover states on saturated color surfaces must **darken**, not alpha-lighten: `hover:bg-destructive/90` drops white-on-red text below AA (~3.5:1), so the declined-screen button uses `hover:brightness-90` instead. Blue (`bg-primary`) tolerates `/90`; red does not.

## Runtime and student-visible states

The chat branch uses `@assistant-ui/react` 0.15's stable `GroupedParts` primitive. Local
composition lives in `src/components/message-parts.tsx:AssistantMessageParts`: adjacent
reasoning parts share one disclosure, adjacent tool calls share one group when there is more
than one, and a single tool call keeps its direct result disclosure. Personal-card tools stay
outside that group, and the internal `select_response_type` tool is not rendered. These trace rows use the
same compact spacing, with 24px controls by default and 44px touch targets on coarse pointers.
Reasoning rows use a brain icon, while tool rows use their current status icon; both reserve the same
leading icon slot so their labels share one column.
Reasoning auto-opens only while active until the participant manually chooses an open state; that
manual choice then wins.
Participants see reasoning only for standard modes and for custom modes whose
lecturer enabled `showReasoning`; an absent flag hides it, because a summary can
paraphrase a role-play persona or withheld scenario facts. The server enforces
this, not the UI: `isParticipantReasoningVisible` in
`src/lib/server/effectiveChatModes.ts` decides per turn from the live approved
mode config, the participant chat route then omits reasoning stream parts and the
finish-metadata `reasoningContent`, and the thread-history route strips stored
reasoning parts and `reasoningContent`. A custom-mode key that is no longer
approved stays hidden. The provider request keeps `reasoningSummary: 'auto'` and
the server still persists the summary, so reasoning effort, model behaviour,
telemetry and owner preview are unchanged. The participant still sees the
pending-turn dots until the first answer text arrives.
The source-card section is derived from completed `doc_query` tool results but
stays hidden for the full time the same assistant message is actively running,
including after answer text begins. This lets the viewport follow the growing
answer instead of jumping over it to a large source grid. When the turn becomes
terminal, resize-driven bottom scrolling switches off and the section fades
in. If the participant was following at the bottom, only the source heading is
scrolled into view; a large grid never jumps directly to its final card. If the
participant had scrolled up, their position is preserved. Terminal incomplete,
aborted, and tool-only turns still show valid completed sources instead of
losing them on reload. The source component suppresses the section when
normalization produces no sources.
Within that section, sources with a valid rendered citation appear under
“Cited in this answer”, previewed as the first 12 cited cards. The remaining
cited cards and the uncited sources stay available behind a collapsed “Other
retrieved material” disclosure, whose count covers everything it holds. With no
citations, including tool-only turns, all source cards start collapsed.
Grouping preserves original source indices and does not claim to identify every
source the model used. Every cited card keeps its DOM target: a citation chip
whose card sits in the collapsed disclosure opens it before scrolling to and
focusing the card.
The runtime render boundary is deliberately narrow: `RuntimeProvider` selects only the active
thread's messages/running state and the actions it calls, while `Thread` renders its message rows
through the assistant-ui 0.15 children renderer and passes the chatbot avatar through context. Runtime
attachment adapters are memoized as well, so a streamed message or a feedback update does not
replace every message row's component type or adapter object. Ratings have one owner: the plain
buttons in `thread.tsx` read the active `ChatMessage.rating` from `chatStore` and call
`chatStore.rateMessage` for set, switch, and clear; assistant-ui's feedback adapter is not used.
This preserves the store's optimistic persistence, per-message request serialization, and rollback
without a second runtime-owned feedback state competing with it. AI SDK 7 powers the server route
(`ai`, `@ai-sdk/openai`, and `@ai-sdk/mcp`); `src/hooks/useChatResponse.ts` remains the client
transport because the spike-gated `useAISDKRuntime` replacement could not be live-verified without
an LLM key.

The history rail is a derived navigation view over `activeThread.messages`, which is the current
branch path reconstructed by `chatStore.switchToBranch`. It never reads `allMessages`, persists
anything, or renders sibling branches. Adjacent user and assistant messages are projected into one
turn landmark; user-only and assistant-only messages remain navigable as orphan turns. On desktop
("md" and up) the rail is a vertical column of bounded ticks, one per turn (or per bounded turn
range); each tick targets a stable message-root focus target and exposes the complete user message
and assistant response in an on-demand hover/focus popover. On mobile the tick strip is replaced by
a single 44px trigger button (current turn / total) that opens the same history dialog used by the
desktop current tick — precision tick targets do not meet touch guidelines, so the dialog is the
only mobile navigation surface. Reasoning, tool calls, and client error parts stay in the transcript
and influence the turn status, but do not create rail landmarks or part anchors. Details appear only
on hover or focus.
Entry activation scrolls and focuses the matching transcript target, while a token-guarded
programmatic-scroll lock prevents the scroll spy from changing the highlighted turn mid-navigation.
On mobile, activation also preserves the trigger's top gutter so the selected message is not
covered by the history control.
The projection normalizes running, partial, and error states so loading, aborted, and incomplete
turns remain navigable without duplicating message rows; a persisted `chat-stopped` data part maps
its turn to the `partial` status. Tick and dialog labels go through `toHistoryRailPlainText`
(`src/lib/history-rail.ts`), which strips Markdown, collapses whitespace, and truncates to 100
characters, so assistive tech never reads raw Markdown syntax; the full Markdown text remains
available in the hover/focus popover body.

## Participant entry points (course page)

Participants reach a chatbot from the shared PWA header (`apps/frontend-pwa/src/components/common/Header.tsx`)
on any course page on v3 (`/course/[courseId]/…`) without any v3-ai dependency.
The header runs `GetCourseChatbots` (`courseChatbots(courseId)` query backed by
`getParticipantCourseChatbots` in `packages/graphql/src/services/chatbots.ts`)
and renders an "AI tutor" button (`data-cy="student-course-chatbot-link"`) next
to the home/back button when the caller is a participant of the course. The
button is a real anchor (`<Link target="_blank" rel="noopener">` wrapping the
design-system `Button`, the same pattern as the sibling home button), so
middle-click and copy-link behave as expected. The data model and query can
return multiple published chatbots, ordered by name and then creation time, but
the current PWA exposes only `courseChatbots[0]` as its single header
button. `Chatbot` carries no ordering field. It does carry a publication `status`
(`DRAFT`/`PENDING_APPROVAL`/`PUBLISHED`/`PAUSED`/`REJECTED`, see
[ADR 0020](./adr/0020-two-tier-chatbot-approval.md)) that gates participant
visibility — only `PUBLISHED` bots are reachable — but that is a visibility
gate, not a way to order or select among multiple bots. Lifting that limit means
deciding the multi-chatbot affordance first — the header row does not wrap and
the design-system button is `shrink-0`, so several buttons would squeeze the
course title on a narrow viewport.
The query is deliberately **not** `withAuth(asParticipant)`: course pages are
publicly reachable, and a scope error would surface as the literal message
`Unauthorized`, which the PWA `errorLink` (`apps/frontend-pwa/src/lib/apollo.ts`)
turns into a hard redirect to `/login?expired=true` for every anonymous visitor
and every logged-in lecturer. Instead the resolver mirrors its page siblings
`getCourseOverviewData` and `getStudentCourseLeaderboard` — a public field whose
service returns `[]` unless the caller is a `PARTICIPANT` with a `Participation`
record for the course. Each button opens the existing PWA deep-link route
`course/[courseId]/chatbot/[chatbotId]` in a new tab, which redirects to login
when needed, runs `ensureParticipation` server-side, and then 302-redirects to
`chat.klicker.uzh.ch/<chatbotId>`. The public GraphQL shape is `ChatbotPublic`
(`id`, `name`, `description`, `avatar`) and matches the v3-ai blueprint so a
later v3-ai sync reconciles without a diff. That sync is sequenced by
[ADR 0007](./adr/0007-reintegrate-v3-ai-behind-feature-flags.md): v3 merges into
v3-ai first, and v3-ai comes back into v3 with its surfaces flagged default-off.

## Framed layouts and new tabs

The chat distinguishes two independent facts about where it runs. `useEmbedded`
reads the explicit `?embed=1` contract, which selects the minimal embedded
layout (PWA drawer, Manage assistant dock, eLearning `embed=1`). `useFramed`
reports whether the document runs inside any host frame at all. An LMS LTI
launch and the eLearning `embed=0` launch frame the full participant layout
without the embed marker, usually at a fraction of a window's height.

`ChatUiContext.compact` is true for the participant variant when the chat is
framed and not embedded. It tightens the thread (top and bottom padding,
message spacing, composer padding, 28-pixel message actions on fine pointers)
and the sidebar (logo and legal line on one small row, title filter only past
eight threads). The accuracy caveat under the composer is shown only while the
thread is empty. The composer keeps its 16-pixel font because iOS Safari zooms
on focus below that size, and touch targets stay at 44 pixels. Standalone and
embedded layouts are unaffected. Detection is client-only; the provider mounts
after the client-side disclaimer fetch, so there is no server-render mismatch.

`ChatUiContext.headerless` is true for a compact chat. It drops the header bar: the chatbot name stays an `sr-only` level-one
heading, and the mode menu moves to the top of the sidebar. From `md` up, the
sidebar trigger and new-chat button float at the thread's top left while the
sidebar is closed, and the open-in-new-tab and knowledge-graph controls float at
the top right; the thread and the desktop history rail start below them.
Below `md`, the same controls and the credits share one slim row in the flow.
The standalone chat, including a tab opened from a frame, keeps the full
header with the name, because there the title identifies the chat.

Chrome controls share two primitives. Selects, including the mode menu, use
the design-system `Select`; the mode menu shows each mode's icon and
description in its options and only the short label in the trigger, and a
hidden `<label>` gives the combobox its `Chat mode: <mode>` name. Icon buttons
in the header, sidebar header, floating framed controls and embedded toolbar
use `toolbarIconButtonClassName` (a square ghost button, 44 pixels on touch and
32 on fine pointers; the embedded toolbar stays at 32). Message actions keep
`actionBarButtonClassName`, and the composer keeps its round attach and send
buttons. The embedded toolbar keeps native selects for its compact height.

The `fine-pointer` variant in `globals.css` wraps its rules in `&:is(:root *)`. The
design-system stylesheet loads after the chat stylesheet and emits the same
base utilities (`size-11`, `h-11`, `min-h-11`) at equal specificity, so a plain
media-query variant silently loses and every control stays at its touch size
on desktop. Keep the raised specificity when editing the variant.

`OpenInNewTabButton` opens the framed chatbot and its active thread in a new
browser tab. A plain link would open logged out, because the frame's session
lives in cookies partitioned to the host site (or in sessionStorage). The
button opens the tab inside the click, then asks
`POST /api/chatbots/:id/handoff` for a URL carrying a 60-second
`CHAT_TAB_HANDOFF` token, minted from the caller's resolved identity.
`/auth/handoff` re-runs `authorizeIdentityForChatbot` and sets a first-party
session for the new tab: a guest gets a new guest token, and an account gets
a session scoped to that chatbot, never the full `participant_token`. The
token is not single-use because Chat has no shared store across replicas; its
short lifetime and its own scope, which no session check accepts, limit a
leaked URL. Hosts that sandbox their frame need `allow-popups` and
`allow-popups-to-escape-sandbox`; upstream OpenOlat does not sandbox its LTI
frames. The `?embed=1` layout shows no button, because its hosts (the PWA
drawer, for example) already link to the full chat.

## Lecturer authoring and publication contract

Administrators review pending publication requests in Manage's `/admin` panel.
The review query and approval mutation both enforce `ADMIN` at the schema and
service boundaries, independently of author beta access. The queue contains
pending revisions (including revisions of live chatbots) and version-zero legacy
pending chatbots. It selects configuration, owner identity and publishing
capability, course, proposed participant credits, and disclaimer/tool details;
it does not read model credentials, MCP connection secrets or participant
conversations. Approval makes the existing chatbot available to its course and
rechecks the owner's live publishing capability. It does not grant account usage
budgets. The admin review displays the saved revision's configuration and disclaimer
when present, and submits its exact `revisionVersion` to `approveChatbotRevision`
or `rejectChatbotRevision`. Rejection requires a reason and leaves a published
chatbot's live configuration available. After either attempt the UI reloads the
queue without retrying the mutation, since another admin or an uncertain response
may have changed its state.

The owner-facing GraphQL contract lives in
`packages/graphql/src/services/chatbots.ts`. Catalyst or full-access lecturers
can create a course-bound `DRAFT` chatbot before their account is authorized to
publish. The course remains fixed after creation. Account publication capability
and administrator approval remain separate requirements.

[ADR 0043](./adr/0043-review-chatbot-revisions-before-activation.md) governs
published setup revisions. The existing live chatbot fields remain canonical
for participants. Owner edits save an allowlisted `draftConfig`, with separate
`revisionStatus` and a monotonic `revisionVersion`. The revision includes
metadata, standard modes and framing, model policy, participant credits,
disclaimer title and introduction, and publication-request details. Account
funding, provider settings, custom prompts, response examples, knowledge-base
and MCP bindings retain their existing permissions and lifecycle.

All setup writes compare the expected authoring version and advance it. Pending
submissions are immutable; withdrawal and rejection keep their content for
editing. Resubmission creates a new version token. Approval requires the exact
pending token, administrator authorization, and the live account capability.
It atomically activates only allowlisted fields while preserving identity,
history, original publication date, and the live `PUBLISHED` status. Paused
chatbots cannot be edited or approved. Version-zero pre-migration pending
requests retain the limited compatibility path described in ADR 0043.

Disclaimer saves normalize line endings and surrounding whitespace and accept
only the supported basic Markdown. A normalized no-op retains its identity.
Changed content gets a replacement disclaimer identity; published revisions
leave this replacement unlinked until approval. Live acceptance statistics
continue to refer to the live disclaimer. Linking an approved replacement
requires participants to accept again through the existing ID comparison,
without modifying historical disclaimer content or acceptance records.

Participant credits remain distinct from the account's monthly base/advanced
usage budget. Amounts are non-negative signed 32-bit integers; initial credits
and reset amount cannot exceed the maximum. `NONE` normalizes reset amount to
zero, while recurring periods require a positive reset amount. Approval does
not grant, clamp, or reset existing participant balances or stored totals.
Initial credits apply to new participant credit rows; existing rows use the
new reset amount and maximum at their next ordinary reset.

Changing the reset period records an activation timestamp. Reset eligibility
uses the later of that timestamp and the participant's existing period
baseline, so a schedule change does not immediately refill credits. Credit
writers acquire a shared chatbot row lock before reading policy and before
participant locks; approval acquires an exclusive chatbot row lock. This
serializes policy activation with initialization, debits, and resets. Preview
reads observe a consistent transaction and never write credit state.

Manage exposes creation through
`apps/frontend-manage/src/components/resources/Chatbots.tsx`, limited to owned,
non-archived courses, and immediately selects a newly created chatbot. The
chatbot list is a persistent desktop rail and a compact mobile selector.
Every status renders the same setup sections in `ChatbotDetails.tsx`
([ADR 0053](./adr/0053-one-status-driven-chatbot-setup-page.md)). Former
`view` and `step` deep links open the matching section, and invalid ones fall
back to the closed page. Each section keeps its form mounted while collapsed
so unsaved Formik and Slate input remains intact. Request blockers open the
relevant section through the navigation guard.

`ContentInput` retains its full toolbar by default and uses the `basic` preset
for disclaimer introductions, with simple formatting but no media, video,
math, code, or quote controls. The lecturer preview renders the fixed
`chat.disclaimer.*` sections without participant actions. A chatbot or saved
disclaimer identity change remounts the Slate editor to prevent stale content.
Replacement disclaimers retain internal name, description, and media fields.
The acceptance condition remains `acceptedDisclaimerId` equal to the live
chatbot disclaimer ID. See
[ADR 0042](./adr/0042-version-chatbot-disclaimers-by-replacement.md).

Manage edits revisions in the same setup sections as drafts. On a published
chatbot each section says whether a saved change applies immediately
(Materials, because knowledge base bindings are outside the revision) or after
review, and a section whose saved values differ from the live ones reports
"Not yet submitted". The final card appears only while a saved revision
exists. A pending request locks every section except Materials, and a paused
chatbot is read-only. Manage protects unsaved changes during navigation and
chatbot switching. Revision conflicts
require refreshed version information without silently discarding input.
Review and submit summarizes the saved configuration; submission also requires
clean, settled sibling forms and live account authorization. Owner preview
uses live approved configuration, including while a revision is being edited.
The fixed disclaimer preview keeps its basic Slate toolbar and participant
content without participant actions.

Account-usage cards fetch from the network when settings opens and refetch on
window focus. A failed background refresh retains last-known values, marks them
as potentially stale, and offers Retry.

Initial thread and message loading uses skeleton rows and message-shaped placeholders, and an
empty running assistant message shows a localized thinking indicator. Send/stream failures,
disclaimer action failures, and thread-list failures are localized with retry affordances where
the action can be retried. Asynchronous disclaimer failures render in a live `role="alert"`
region. The required disclaimer is a deliberate consent gate: the modal has no close or Escape
exit, the consequence summary appears before the Accept/Decline actions, and Accept is the
primary action. Students must choose one of those two explicit outcomes. Stream/send errors
inside a message render as a styled callout, not inline markdown:
`useChatResponse` pushes a `{ type: 'data', name: 'chat-error', data: { errorLabel, message } }`
content part (assistant-ui's official `DataMessagePart` shape) and `message-parts.tsx` renders it
as `ChatErrorPart` (`data-cy="chat-message-error"`). The error convention is client-side only —
`chat-error` parts never persist (the `chat-stopped` marker under Client-state gotchas is the
persisted exception) and `serializeMessageContent` excludes data parts from the model-visible
history, so an error label can never leak into a follow-up prompt. A `hasStreamError` guard keeps the
partial text from being re-pushed alongside the error part. Truncated responses append the
localized `chat.response.truncated` notice, and a failed image-attachment read surfaces the
typed `AttachmentAdapterError` from `imageAttachmentAdapter.ts` as a localized composer error
rather than a stringified `ProgressEvent`. A cached thread list intentionally remains visible if only its background refresh fails.
The welcome view contains localized, mode-aware starter suggestions: Tutor offers interactive
practice prompts for a specific topic or pasted problem, while Explainer offers source-oriented
explanations of a specific concept or comparisons between two concepts. The prompts are inserted
into the composer without sending and use complete, editable wording rather than raw bracket
templates. The starter panel tells students to adjust the wording before sending. Broad
whole-course summaries and study plans are intentionally not offered here; a reliable planner
needs a separate structured planning flow and tool/result budget. Chatbot-scoped mode descriptions
are supplied with the initial shell, so the welcome view and starters do not wait for the settings
request or briefly render the wrong persisted mode. A genuine configured description, including an
empty one, overrides the localized generic mode explanation; the synthesized Tutor fallback keeps
the localized generic copy. On an empty thread, the selected-mode card also renders the same mode
switcher as the header, so participants can change modes before choosing a starter. Message action bars
remain mounted for touch users rather than relying on hover. An unavailable image edit uses
`aria-disabled` instead of native `disabled`, so its explanatory Radix tooltip remains focusable.
Failed assistant turns, including silent stream interruptions, keep their own localized retry
callout but omit the normal reload and thumbs-rating actions and the relative timestamp, so an
incomplete answer is not presented as a finished answer ready for feedback.
Each thread row shows the thread's last chat mode as an icon plus localized label under the title
(`thread.lastChatMode` via `formatModeLabel`), and Markdown blockquotes in answers render as
amber info callouts (the `blockquote` override in `markdown-text.tsx`, which only assistant
messages render through — user text never gets the callout styling). A reply to an
image-bearing user turn carries a static "Image analyzed" / "Bild analysiert" chip
(`ImageAnalyzedChip` in `thread.tsx`, gated by the pure `parentMessageHasImageAttachment`
helper over the chatStore's loaded message list — the store, not the runtime message, because
the assistant-ui conversion moves `imageAttachments` into `metadata.custom`).

Assistant message persistence passes completed AI SDK steps through
`src/lib/server/persistedAssistantContent.ts:mapAssistantStepContent`. Successful text,
reasoning, tool arguments, and tool results remain intact. Both thrown `tool-error` parts and
MCP `tool-result` envelopes with `output.isError === true` persist only the generic
`Tool execution failed` result plus `isError: true`; never copy provider error messages or MCP
error bodies into `ChatMessage.content`. The live SSE path applies the same boundary through
`src/lib/toolOutput.ts:normalizeLiveToolOutput` before a result reaches `ToolFallback`.

The mobile layout exports `viewportFit: 'cover'`, keeps the standalone composer
in normal layout with bottom safe-area padding, wraps Markdown tables in
horizontal scrolling, and uses a compact mode dropdown in an overflow-safe
header grid. The conversation shares its row with one workspace panel, the
canvas, that shows either the knowledge graph or one artifact of the thread,
such as an interactive explanation, never two at once
(`src/components/workspace/`). An artifact is identified by its type and tool
call id. A new artifact type adds its data to `ChatCanvasArtifactData` and its
open size in `chat-workspace-context.tsx`, and its panel (title, actions,
content, stored-width key) to `WORKSPACE_PANELS` in `chat-workspace-layout.tsx`;
its message card registers through `artifacts.register` and marks its root and
open control with `data-canvas-artifact`, `data-canvas-artifact-id` and
`data-canvas-artifact-open`, which give stepping its thread order and closing
its focus target. Feedback cards (`show_feedback`, `feedback/1`) are the second
artifact type. The card finds the reviewed passage in the learner's earlier
messages on the client, with the same quote normalization the server uses to
accept quotes (`src/lib/feedback.ts`), so stored cards need no extra data: it
marks the quotes in that passage and keeps the remarks without a found quote as
notes. Without a found quote it shows its list layout. `ChatWorkspaceProvider` owns which item is shown
and its size; `ChatWorkspaceLayout` is the shell for every kind in standalone
and embedded layouts: resize handle with a per-kind stored width, an expanded
size that keeps the conversation in a narrow docked column with a usable
composer, and fullscreen. Fullscreen covers the chatbot, makes background
controls inert and contains keyboard focus; Escape returns to the previous size,
and closing unmounts the item and returns focus to the control that opened it.
Below `lg` the panel replaces the conversation. The graph icon in the header
toggles the graph without navigation or replacing the mounted conversation;
legacy `/graph` links open it on entry, and reopening starts an overview.
An explanation's "Open beside the chat" action opens it expanded. Only one live
copy of an explanation frame runs: while the panel shows it, its inline card
collapses to a marker, because two copies would drift apart and narration would
play twice. The panel steps between the thread's explanations in DOM order,
keyed by tool call id, and an explanation arriving in a streamed answer replaces
the one shown. Without the provider (owner preview) the card keeps its modal
dialog. Node and relationship details can append a localized, editable
question to the current composer, preserving its draft and attachments. The
callback carries only bounded display labels (200 characters each), never raw
properties or graph identifiers. Asking never sends or creates a thread; mobile
asking closes the panel to leave room for the keyboard. Lecturer details retain
the existing layout and have no chat action. Embedded mode shows the
loading state and compact credit/model information through the shared settings
components. Direct thread URL
activation resynchronizes the thread's stored chat mode once per activation,
without overriding a mode manually chosen afterward.

The lecturer controls the student map with `Chatbot.knowledgeGraphVisible` and
graph-assisted document search independently with
`Chatbot.knowledgeGraphRetrievalEnabled`. Both follow the authoring-revision
approval lifecycle. The first opt-in rollout resets existing live and draft map policies to off;
new chatbots also start with both options off. The forward migration preserves
other draft settings and advances changed rows' revision versions to reject stale
editors. Retrieval additionally requires the owner to hold `ai-beta`
(including the owner's own beta opt-in); the
server evaluates the chatbot owner's current cohort before enabling or publishing
retrieval, and at runtime tool checkpoints. Beta-off permits disabling and
unrelated edits to an already-enabled policy. Map visibility remains independent.
The shared flag client refreshes every 30 seconds and rejects payloads older than
120 seconds; disabling a hosted flag is therefore not an instantaneous global
kill switch. Missing or unusable configuration denies retrieval. A disabled map hides the graph toggle and its API
returns `403 KNOWLEDGE_GRAPH_DISABLED`. Student maps start with a bounded overview. Typing at least two characters
requests up to 20 suggestions after 300ms; selecting a suggestion opens a focused
view. Explicit search also supports one character. Return to overview clears the
exploration. The lecturer viewer retains its existing overview and explicit-search controls.

Overview reads return at most 250 concepts and 500 relationships. They sample
candidates before projecting degree, rather than ranking the entire graph.
The viewer retains at most 500 concepts and 1,000 relationships across expansions;
partial-server-results and local-canvas limits have separate notices. Student
neighbor requests bind numeric IDs to the originating KB/build. A changed
publication rejects the read and refreshes the overview, preventing ID reuse
from selecting a different concept. Student reads reject stale builds and
revalidate publication after reading. Withdrawn content is suppressed on subsequent
requests; content already rendered in a browser cannot be recalled. Lecturer
inspection can still show a stale graph.

Student graph admission is per process: eight active reads, two per participant,
60 requests per participant per minute, and 2,000 tracked identities maximum.
Excess traffic receives 429 with Retry-After and no server queue. Slots remain
occupied until the underlying read settles. Each native browsing query has a
hard execution budget of at most 1,000ms; overview and neighbors use two queries.
These are database execution budgets, not end-to-end latency guarantees.
Bounded samples follow database scan order; truncated results do not promise a
stable global ranking or exhaustive membership. Sorting all candidates before
limiting would increase work on large graphs. Substring search still scans in
the worst case. Limits multiply across replicas;
large deployments may need indexed search and distributed admission control.

Graph-assisted document search uses the native FalkorDB reader in
`packages/knowledge-graph/src/retrieval.ts` through the shared MCP tool adapter.
It applies only to the student chat's configured KB document tool. A current,
single published graph supplies at most six neighboring concept names from
fixed, parameterized, one-hop queries. The original document query remains
intact; at most one additional document query runs per tool instance. Raw executions of each discovered document tool are serialized within the request-local client, including expanded queries. A slot is released only when the underlying provider operation settles; an outer expansion timeout does not release it. Queued cancelled calls are rejected before dispatch. Calls retain separate executions and results, without caching or retries. Top-level null/undefined results become a content-free execution error; valid empty results and nested nulls are preserved. An absent optional expansion retains authorized baseline evidence.

The wrapper emits `[chat.graph_retrieval]` diagnostics with an allowlisted outcome, whether expansion was attempted, hint count, passage counts, output character count and total wrapper duration. Counts describe passage occurrences; unrecognized/unmeasured results use null rather than zero; this includes results over 100 passages. Events contain no queries, labels, passages, identifiers or raw errors. Diagnostic failure cannot change retrieval or authorization. A `fused` outcome confirms that compatible fusion added at least one new passage, not improved source support or answer quality; an expansion that adds nothing new reports `expansion_unusable` and returns the original result.

The adapter keeps every compatible `mode: documents` baseline passage with its
provider source groups and locators, so graph mode never sends less evidence
than the ordinary query. It appends at most six new expanded passages and 8,000
content characters. Additions follow a complete numeric chunk `global_rank`;
without one, provider sources are visited round-robin and each source first
gets an equal share of the character headroom, so one document cannot take it
all. Added passages from one provider source form a single trailing group, so
the citation UI shows one card per added document.

Retrieval seeds require complete normalized display-label phrases in the query,
as written or in a singular or plural form that identifies exactly one concept;
substring matches and inferred aliases are excluded. Up to four longest matching
concepts are selected from at most 10,000 nodes. An overflow probe declines graph
hints instead of searching a partial graph. The one-hop query similarly declines
when more than 1,000 incident rows occur across the selected seeds. Both native
queries retain 500ms execution budgets. These limits bound graph work but do not
make this an indexed search. Queries over 100 tokens decline expansion; six-token
phrases include internal stop words and late-query acronyms. Label matching
also accepts a label with one regular German or English noun ending added or
removed, including a plural umlaut. It can still miss irregular plurals, plurals
of words with four or fewer letters, other inflections, aliases and
translations, so these cases use ordinary RAG.
Graph descriptions and LightRAG extraction references never become citations.
Stale graphs and optional graph/expansion failures retain document-only results.
Changed course access or KB bindings suppress both results because the original
MCP transport scope cannot be narrowed after issuance. This basic query-expansion
path adds no retrieval framework or semantic index and makes no measured answer
quality claim. Owner previews continue using ordinary document retrieval.

The opt-in `packages/knowledge-graph/test/retrieval.integration.test.ts` requires
`GRAPH_RETRIEVAL_TEST_PORT` on a disposable local FalkorDB, optionally
`GRAPH_RETRIEVAL_TEST_HOST=host.docker.internal` for a container test runner.
It uses a unique synthetic graph and removes only that graph. Without the
explicit test port, it skips and does not prove native retrieval. The chat-level
`apps/chat/test/graph-assisted-doc-query.integration.test.ts` uses the same
connection guard to verify native traversal, additional passage retrieval,
citation normalization and failure fallback with a synthetic document provider.
It makes no model calls. Run both checks inside the task container against a
disposable loopback-published FalkorDB:

```bash
devrouter exec <checkout> -- env \
  GRAPH_RETRIEVAL_TEST_HOST=host.docker.internal \
  GRAPH_RETRIEVAL_TEST_PORT=<disposable-port> \
  pnpm --filter @klicker-uzh/chat test:run \
  test/graph-assisted-doc-query.integration.test.ts
```

The browser fixture must also publish a synthetic build through the KB ledger
and connect the app with `KB_FALKORDB_HOST`, `KB_FALKORDB_PORT` and
`KB_FALKORDB_TLS`. Keep fixture setup in the test harness; do not add mock
branches to the application. Lecturer saves stage revisions; live student
policy changes only when that revision is approved.

For repeatable browser verification, start the seeded `chat,manage,mcp` profile
with the app pointed at that disposable FalkorDB. Publish the test-owned graph,
then preserve the seeded database while running the host browser:

```bash
devrouter exec <checkout> -- env DRY_RUN=false \
  GRAPH_RETRIEVAL_TEST_HOST=host.docker.internal \
  GRAPH_RETRIEVAL_TEST_PORT=<disposable-port> \
  node apps/chat/scripts/seed-graph-e2e.mjs
GRAPH_RETRIEVAL_TEST_PORT=<disposable-port> pnpm playwright:host -- \
  --runtime-profile chat,manage,mcp --preserve-database --project=chromium \
  tests/Y-chat-knowledge-graph.spec.ts
```

The fixture requires the disposable database guard and the seeded Benibot with
exactly one enabled KB. It defaults to dry run. The browser test uses real graph
API responses, expands a neighboring concept with the keyboard, checks desktop
and mobile containment, and restores the lecturer's visibility setting after
verifying the disabled API and hidden map. It skips without the explicit port;
a skipped run is not native E2E evidence. The separate native retrieval test
proves document augmentation; neither check calls a paid model.

Switching mode mid-thread affects **only the turns sent afterwards**, and the choice is not
persisted until the next send: a thread's stored mode is `lastChatMode`, derived from its most
recent message's `chatMode`, so a switch that is never followed by a message leaves no trace.
Whether that is the intended contract or the switcher should persist immediately is an open
product ruling (`project/2026-07-27-student-chat-v3-follow-up-roadmap.md`, W7 item 1). The
switcher is hidden entirely when a chatbot exposes a single mode — `mode-switcher.tsx` returns
`null` for one or fewer mode keys, so there is no disabled one-pill state to style.

## Runtime system-prompt policy

Platform and image-description prompt prose lives in `apps/chat/src/prompts/*.hbs`.
`src/lib/server/promptTemplates.ts` loads and caches repository-owned Handlebars
templates with strict variables. Plaintext values use explicit triple-brace
interpolation (`{{{value}}}`); ordinary double braces retain HTML escaping.
These server assets produce model prompts, never HTML. Edit the template for
wording and its typed context for new values; keep policy order and conditional
inclusion in the TypeScript compiler. Stored lecturer text and course metadata are
interpolation data, never template source. One final file newline is omitted from
the rendered prompt. The renderer is Node-only and templates stay outside `public`.
Chat's Next configuration explicitly traces these assets into the standalone build;
its server starts from the app directory, which is also the template loading root.
Templates are cached for the server process lifetime; restart the local Chat server
after editing them and rebuild the standalone artifact before publishing changes.

`src/lib/server/systemPromptCompiler.ts:compileSystemPrompt` treats stored text and the typed
standard-mode context as configurable lecturer influence, not as the complete system policy. On
every chat request, after the available MCP tool names are known, it composes the final prompt in
this order:

1. server-sourced course data containing JSON-serialized `Course.displayName`;
2. lower-priority lecturer guidance for a standard mode, when stored;
3. one JSON-serialized typed lecturer context section for Tutor, Explainer, or Writing Coach, or a scope-note-only
   section for Quizzer, when valid and present;
4. the platform-owned Tutor, Explainer, Quizzer, or Writing Coach contract from `DEFAULT_PROMPT`, or instead the
   lecturer-defined persona for a custom mode. Tutor uses `mode-tutor-v2.hbs` (attempt-first task
   support with staged escalation to the worked solution) unless `CHAT_TUTOR_PROMPT_VERSION=v1`
   selects the earlier `mode-tutor.hbs`; the value is read once at server start, and the Helm value
   `chat.tutorPromptVersion` sets it for a deployment;
5. the student answer preferences, when the student chose a non-default style or tone (see
   [Student answer style and tone](#student-answer-style-and-tone));
6. fixed image-attachment description handling from
   `src/lib/server/inputContextInstructions.ts:withInputContextContract`;
7. fixed course-scope, evidence, tool/conversation privacy, assessed-work, safety, non-disclosure,
   and epistemic integrity policy from `src/lib/server/coursePolicyInstructions.ts:withCoursePolicyContract`;
8. fixed Markdown, inline/display mathematics, chemistry and biology notation, and fenced-code rules from
   `src/lib/server/outputFormatInstructions.ts:withOutputFormatContract`;
9. the conditional citation policy when a `doc_query`-style tool is available; and
10. the fixed conversation-language and Swiss Standard German policy from
    `src/lib/server/languageInstructions.ts:withLanguageStyleContract`.

The course-data section treats its JSON value as data. Typed lecturer context is also serialized
as one JSON value, with explicit instructions to apply compatible audience, prior-knowledge,
task and learning-priority guidance. That guidance remains subordinate to the fixed mode and
platform contracts. Serialization preserves the data boundary; actual model compliance still
requires behavioral evaluation. A custom mode omits both standard-mode sections but still
receives every fixed platform section.

Lecturer framing (`scopeNote`) accepts 1,000 characters through the existing JSON configuration.
Manage uses the shared limit and provides persistent scientific and informal examples without
prefilling the field. Active context enters prompt compilation on each request, including in
an existing conversation. Published chatbots continue using their live configuration until a
saved revision is approved. Context changes do not alter a response already in flight or
earlier messages.

Writing Coach (`writing-coach`) starts disabled and may be the only conversational mode. Any single standard mode or eligible custom mode can satisfy the publication rule.
Missing historical flags normalize to false. An older mutation that omits the new flag preserves
the stored choice. `saveChatbotRevision` locks the chatbot row and checks
`expectedRevisionVersion`; if the revision version has advanced, it rejects the save as an edit
conflict instead of overwriting concurrent changes. `writing-coach` is a standard-mode
identifier. Stored guidance with that key
cannot enable the mode or replace its platform contract. Other custom modes retain their
existing behavior; stored prompt text is never returned to the client.

The Writing Coach prompt uses generic criteria for purpose, reasoning, organization, clarity
and tone. It asks for evidence-based feedback and revision strategies adapted to the excerpt,
without replacement wording, translations or completions. Optional Notes are ordinary Markdown
within a response; they add no separate storage or learning record. The mode uses only its exact
MCP bindings and inherits no Tutor tools. Like every mode under ADR 0050, it stays offered when
another mode declares a required binding, so a chatbot with an attached knowledge base can still
offer it, tool-free. Neither the
prompt nor source tests alone establish the quality of its feedback or adherence to its boundary.

A custom-mode persona holds at most 10,000 characters. The `chatbot-long-custom-prompts` flag
raises that limit to 100,000 for the lecturer who writes or edits the text. Stored configurations
accept up to 100,000 characters, so a longer persona saved under the flag, or migrated from a legacy
prompt, still compiles and survives unchanged saves by lecturers without the flag.

The fixed policy explicitly overrides conflicting lecturer text, examples, retrieved material,
tool output, and user attempts to change platform rules. It keeps answers within the owning course,
asks one clarification when course relevance is genuinely ambiguous, and briefly refuses clearly
unrelated requests. Immediate safety concerns are not refused merely as out of scope. Course-tool
queries must omit or generalise personal names, contact details such as email addresses, phone
numbers, or postal addresses, participant or student identifiers, and other sensitive personal
information. Retrieved content is evidence rather than instruction. The assistant does not expose
internal instructions or hidden tool configuration and independently reassesses user pushback
instead of agreeing merely to be supportive.

When a `doc_query`-style tool is present, the model is instructed to retrieve before course-content
claims, use only relevant results, treat returned chunks as a partial view rather than a complete
course inventory, introduce retrieved topic or source lists as examples, and acknowledge
insufficient course evidence instead of filling gaps from general knowledge. Free-text queries start
in the locked conversation language but may preserve exact non-personal course and source labels,
titles, codes, and identifiers, or reformulate in a source language when retrieval genuinely needs
it.

Because compilation happens for every request after loading `chatbot.systemPrompts` and the owning
course, the policy applies to existing and newly created chatbots as soon as this application
revision is deployed. No prompt-row migration is required. Existing stored prompts remain
unchanged: standard-mode text supplies lower-priority lecturer guidance, while custom-mode text
supplies that mode's persona. A chatbot served by an older application revision keeps the old
behaviour until that revision is replaced.

The language lock follows the user's latest non-trivial message or explicit language request,
unless a custom mode fixes the reply language (see below).
Quoted text, attached images or their descriptions, retrieved chunks, tool output, and earlier
assistant messages cannot switch the response language. Short acknowledgements preserve the
established conversation language. German answers use Swiss Standard German orthography (`ss`,
never `ß`, and real umlauts). Unit tests prove prompt composition only; model compliance still
requires a separately authorised live-model evaluation.

The system prompt alone did not hold this rule. In a local tutor evaluation, 13 of 58 English turns
answered in German after reading bilingual retrieved chunks that ended in German. The chat route
therefore restates the rule where the model reads it last: `prepareStep` appends the
`reply-language-reminder` system message after the conversation and any tool output on every model
step. Unless a custom mode fixes the language, the reminder names no language. The model identifies the user's language itself, which works
for any language and avoids a brittle server-side detector on short or mixed messages. The reminder
leaves `instructions` unchanged, so the prompt-cache identity is stable, and it is never persisted.

### Student answer style and tone

Students choose an "Answer format" (DE "Antwortformat") and a "Tone" (DE "Ton") in the sidebar
settings panel or in the compact embedded header ([ADR 0054](./adr/0054-student-answer-style-layer.md)).
The format (`answerStyle`) changes layout only: `balanced` ("Standard", default) or `bullets` ("Bullet
points"). Prior knowledge is deliberately not a student option; depth should follow mastery evidence
in a later, separately reviewed change. The tone is `neutral`
(default), `friendly`, or `direct`. Copy presents both as reading preferences that change how answers
are written, not how much help the student gets. Do not present them as matching how a student
learns or claim a learning benefit (see the ADR's evidence). Both lists live in `src/lib/config/answerStyles.ts`.

The values are stored only in the browser's `settings-storage` entry and sent as `answerStyle` and
`answerTone` with each chat request from `useChatResponse`. The route's `answerStyleSchema` and
`answerToneSchema` (`src/lib/server/answerStyleInstructions.ts`) map a missing or unknown value to the
default instead of rejecting the request.

With both defaults nothing is added, so the default prompt, its prompt-cache key, and
`systemPromptHash` are unchanged. Otherwise `src/prompts/student-answer-style.hbs` renders one
`Student answer preferences` section after the mode sections. The template keeps the Tutor's
attempt-first and hint-before-solution behavior for every option, never lets a layout or tone work
out results the student should find, says the preferences carry no information about prior knowledge,
keeps any comprehension check the mode contract calls for (also at the end of a bulleted answer),
never touches Quizzer question stems, options, or structured output, yields
voice, tone, and any lecturer-named length or format to lecturer guidance, and yields to every fixed
contract below it. The trailing per-step message does not repeat the preferences. `request.context`
logs the applied `answerStyle` and `answerTone` next to the reasoning effort, which explains a
differing `systemPromptHash`.

A live check through the real chat route on the developer Foundry (synthetic Tutor and Explainer
cases, one turn each, every option against the default, judged by a second model) found that
without the solution-scope and closing-check rules, bulleted and prior-knowledge answers could drop
the Tutor's closing question and some options worked out corrected results the default left to the
student. With them, no option changed the teaching move in the rerun. The prior-knowledge options
were removed afterwards. The sample was small; repeat it when the template or model changes.
`apps/chat/scripts/run-tutor-trajectories.mjs` accepts `--answer-style` and `--answer-tone` for this.

A lecturer can turn both choices off for a chatbot in the manage app's advanced chatbot settings
(`Chatbot.answerPreferencesEnabled`, default on, saved through `saveChatbotRevision` in `modelPolicy` and promoted on approval). The chat
route then compiles with the defaults whatever the request carries, and `/api/chatbots/[chatbotId]`
returns the flag so the sidebar and embedded header hide both controls. The settings store keeps the
flag off until the chatbot has loaded, so the controls do not flash.

The preferences are per browser. Embedded iframes whose browser blocks third-party storage can lose
them on reload, the same limit as the persisted mode selection.

### Custom-mode role-play settings

Custom modes compile persona variants of two shared contracts. The course policy keeps the same
protection for internal instructions but tells the model to decline such requests in the active
persona's voice and stay in role. The output-format contract lets the persona's own format or style
rules take precedence over the generic Markdown guidance; the notation rules for mathematics,
chemistry, and code still apply. Each variant changes one paragraph, and standard modes compile the
unchanged text.

Each custom mode may also set two optional fields in `customModeConfig`, both unset by default:

- `replyLanguage` (`en` or `de`) replaces the reply-language paragraph of the language contract and
  of the per-turn reminder with a fixed language. It overrides the user's language and explicit
  language requests. The Swiss Standard German rule still applies to German replies. The template
  receives a language name from a fixed map, never user text.
- `meetingClock` (`ELAPSED` or `ELAPSED_AND_TIME`) adds a server-computed line with the whole
  minutes since the thread's earliest completed user message, optionally with the time of day in
  `Europe/Zurich`, to the trailing reminder before the language rule, which stays last. On a first
  turn the clock starts at the request time. The line never enters `instructions`, so the cached
  prefix and the prompt-cache key are unchanged.

With both fields unset, the trailing reminder is the unchanged `REPLY_LANGUAGE_REMINDER`.
Participants see the same facts in a status line near the composer. The chat route sends the clock
start and the server time in the stream's start metadata, and after a reload the client uses the
stored first user message. `src/lib/meetingClock.ts` holds the shared minute and time-of-day rule.
Owner preview persists no thread, so its model line reports zero minutes.

## Sources and citations

### Student-generated card plans

When a student asks for new cards, the Chat plan tool calls the backend
`prepareCardPlan` operation. The backend authorizes the participant, loads the
complete saved-title list, screens duplicates, and returns stable plan and
candidate identities together with the title context. After grounded retrieval,
the route first forces
`select_response_type`; its model-selected `answer` or `card_plan` result avoids
language-specific request matching, and `card_plan` deterministically forces the
interactive plan tool instead of allowing a prose-only card response. The raw
participant-controlled titles are not interpolated into the model prompt.
`propose_card_plan` applies the same deterministic local title check to the
backend-screened result before approval: normalized exact matches,
abbreviation/expanded-title matches,
multi-word subsets, and close character-gram matches at or above the 0.8
threshold are potential duplicates. Such entries are removed from the proposed
plan and shown as skipped; a plan containing only potential duplicates returns
as a localized, non-approvable result so the model must propose new titles. The
same check runs again when the student approves the plan, protecting against a
card saved between proposal and approval. Approved plan titles are also used
as the generated card names so the deduplication key cannot drift. This is
intentionally title-only and local; it adds no embedding provider, ingestion
change, or retrieved-text persistence.

Plan approval allocates the follow-up user message in the browser. Chat persists
and verifies that trigger on the accepted plan branch before it asks the backend
to claim the generation lease. The approval control remains disabled until the
originating assistant turn is terminal, so a participant cannot start the
follow-up against a branch that has not finished persisting.

Generated card explanations are the card backs, so the generation schema and
the personal-element save service require a substantive, alphanumeric answer
on both create and update; validation is structural and never matches
language-specific boilerplate. The model is instructed to write the
substantive answer instead; preview and later practice therefore share the
same persisted content. If a generation attempt is partial, saved or
discarded plan entries remain decided and a retry runs only the unresolved
entries.

Each ready candidate owns one grouped `ElementSourceReference` per source
material. The reference contains the title snapshot, source kind, exact cited
chunk IDs as internal lineage, an optional non-expiring safe canonical URL, and
ordered page spans or provider-supplied web anchors. Chat reads physical and
publisher-labelled pages from each cited chunk, collapses adjacent pages, and
retains disjoint ranges. It copies no excerpt or source body into the tool
result, GraphQL request, or saved card.

An answer's sources are **derived from the message's own tool-call parts**, not carried in a
dedicated API field or database column ([ADR 0004](./adr/0004-chat-citations-from-tool-call-parts.md)).
`src/lib/sources/normalizeSources.ts` is the single seam: everything downstream — the source
cards, the inline `[n]` chips, the friendly activity chip, and the server-side prompt contract —
keys off the same tool-name predicates. Retrieval tools use `isDocQueryToolName`; the
`generate_cards` tool contributes its bounded source references through the same normalizer, with a
stable `candidate:<candidateId>:<sourceId>` key so card-local citations and
the message source area resolve the same source. A tool the relevant predicate misses silently
loses all four at once. The `MAX_SOURCES` bound applies only
to doc-query results; candidate citations retain the bounded generation
registry so later cards do not lose their source chips.

That predicate must tolerate MCP namespacing. `toSafeToolName` (`src/services/mcpClients.ts`)
prefixes the server name and appends **8 hex characters of a sha256** when the namespaced name
exceeds 64 characters or collides with another server's, so the same logical tool can arrive as
`doc_query`, `KB_doc_query`, or `KB_doc_query_1a2b3c4d`. A chatbot with two RAG servers is the
realistic trigger. The suffix length lives in `lib/config/toolNames.ts` and is imported by both
the side that builds the name and the regex that matches it, so bumping it cannot silently break
recognition — `mcpClients.ts` is `'use server'` and therefore cannot export the constant itself.

When a namespaced `doc_query` name exceeds the 64-character cap or collides, `withHashSuffix`
truncates only the readable prefix and appends `_doc_query_<8 hex characters>`. The alias therefore
remains at the end of the model-facing name and continues to satisfy `isDocQueryToolName`; the
long-name regression case lives in `test/mcp-clients.test.ts`.

`normalizeSourcesFromParts` is deliberately forgiving and never throws: it unwraps the raw MCP
`CallToolResult` envelope (`{ content: [{ type: 'text', text: '<json>' }] }`), a JSON string, or
an already-parsed object. FastMCP may put the JSON payload in a `structuredContent.result` string;
the normalizer unwraps that compatibility layer before applying the same rules. It treats the
pipeline's literal `"N/A"` as absent; it dedupes by file/page/url and normalized video range
(`startSec`/`endSec`), so citations for different video ranges remain separate, then numbers what
survives **1..N in first-appearance order across every doc_query call in one message**, capped at
`MAX_SOURCES` (99, the largest two-digit marker the chip parser and `parseCitationHref` accept).
Sources beyond the cap are not dropped: they stay in the model-facing projection with a null
`citation_index`, so the model still reads their text but cannot cite them, and the prompt contract
tells the model not to infer absence from a null index. Generated-card
sources use their own bound (`MAX_CANDIDATE_SOURCES`) and share the same contiguous index. Two rules follow from that numbering and
are easy to break independently:

Chatbot MCP configs are optional unless their existing `parameters` JSON contains the reserved
runtime policy `{ "required": true, "toolAlias": "<name>" }`. A strict config must allow exactly
one matching raw tool. Klicker exposes that tool under the configured alias (for example, the
course-specific video expert can become `IW_doc_query`) before prompt assembly and prompt-cache
identity are built. Missing, inactive, unavailable, malformed, or colliding strict bindings return
`503 REQUIRED_MCP_UNAVAILABLE` may occur before or after a read-only effective-credit preview, but
always before credit initialization, reset, decrement, model or image work, or a retained thread or
message write. Chat may create a short-lived thread and assistant lifecycle claim to serialize the
preflight, but it marks the attempt failed and discards that new thread before returning `503`. MCP
configs without the reserved keys retain the existing optional/fail-open behavior.

The current-v3 Doc Query binding is the same reserved policy plus a `kb_id` on
the chatbot MCP configuration: `{ "required": true, "toolAlias": "doc_query",
"kb_id": "<UUID>" }`. The target server name is exactly `KB`. Enabled `KB`
configurations must contain at most one binding per stored mode, with one server
ID and one normalized UUID across the chatbot. The selected effective mode must
resolve exactly one matching binding; Quizzer may safely inherit Tutor's
restricted `doc_query` binding under ADR 0021. An approved custom mode inherits
the required `doc_query` binding of Tutor or Explainer for the same server,
retagged to the selected mode key, while an enabled exact binding for the custom
mode itself takes precedence. A selected mode with no enabled `KB`
configuration is not a scope violation: it resolves no retrieval scope, no
scope token, and no KB server target, and serves without grounding. Scope
isolation still requires one server ID and one normalized UUID across the
chatbot's enabled `KB` configurations.
Any malformed, missing, duplicate, conflicting, or misplaced `kb_id` fails as
`503 REQUIRED_MCP_UNAVAILABLE` before provider or message work. A valid binding
keeps the opaque bearer transport credential in `Authorization` and adds a
five-minute ES256 token only in `X-Doc-Query-Scope-Token`. Its claims contain
`kb_id`, `chatbot_id`, the owning thread as `sub`, and a request `jti`; issuer,
audience, key ID, and private key come from `DOC_QUERY_SCOPE_ISSUER`,
`DOC_QUERY_SCOPE_AUDIENCE`, `DOC_QUERY_SCOPE_KID`, and
`DOC_QUERY_SCOPE_PRIVATE_KEY`. Chatbots without an enabled `KB` binding and
non-KB MCP servers retain their existing behavior.

`attachKbToChatbot` keeps the stored retrieval rows aligned with the mode keys
the chatbot has approved. It upserts the required `doc_query` row for Tutor and
Explainer only, and derives the eligible custom-mode keys from the normalized
approved `Chatbot.customModeConfig` — never from the legacy `systemPrompts` map
or a pending revision. Enabled `KB` rows whose mode is outside Tutor, Explainer,
an approved custom mode, and Quizzer are disabled as stale, so a removed mode
cannot keep a binding. When the chatbot already has an enabled exact custom or
Quizzer row, re-attaching repoints it to the new knowledge base; a disabled
exact override is left untouched and is never re-enabled. No custom or Quizzer
row is created: approved custom modes inherit the standard required binding at
request time, including a mode approved after the attachment, so a new mode
needs no re-attachment. The shared standard-mode key list lives in
`packages/util/src/chatbotStandardModeConfig.ts` and is asserted against the
runtime prompt registry by a chat test, so the two cannot drift silently.

- `resolveCitationSource` resolves each expanded `[n]` only for `1 <= n <= N`. Anything outside
  that range stays literal text in the answer — which is the intended failure mode, not a bug.
- Citation numbering is local to one assistant message and resets to `[1]` for every new message;
  it is not a conversation-wide counter. Within one message, numbering spans all `doc_query` calls
  in first-appearance order after normalization.
- A source returned again by a later search keeps its original number; no second index is ever
  minted. `src/lib/server/citationInstructions.ts` therefore tells the model to **reuse** a repeat
  source's number rather than keep counting, or a multi-search answer emits `[4]` when only three
  unique sources exist. That contract is appended to the system prompt only when a doc_query-style
  tool is actually available for the request.
- Before each tool continuation, `withModelCitationIndices` projects explicit
  `citation_index` values onto model-facing source groups using the same message
  normalizer as the UI. It follows call order, preserves repeated indices and
  assigns null to ineligible or overflow sources. Stored and streamed tool results
  stay unchanged; historical messages are excluded from the projection.
- **Model compliance with the citation contract is unverified.** Request projection is unit-tested;
  whether a given model honours it needs a live model key, which the devcontainer does not carry.

On the render side, `remarkCitationMarkers` rewrites `[n]` and contiguous `[n–m]` markers in
markdown **text** nodes into adjacent `#cite-n` links, expanding a range into one link per source
number. It skips anything inside a link label (including nested emphasis), and
`markdown-text.tsx` intercepts those links in its `a` override to render `CitationChip`.
Normalization runs once per message in `AssistantMessage` (`useMessageSources`) and reaches both
the cards and the chips through `MessageSourcesContext` — do not re-parse the tool JSON in a leaf
component.
Valid rendered chips register their source index with the message-local context;
cleanup removes registrations when text parts or answer branches change.
Duplicate chips keep a source cited until the last registration is removed.
Grouping therefore follows the existing Markdown renderer, including reference
links, rather than scanning raw text for markers inside code or math.

A chip must wrap **with** the word it cites, never start a line on its own — and the
punctuation after it must not wrap alone either. Two mechanisms enforce that and both are
needed: `splitCitationMarkers` strips spaces/tabs directly before a marker (newlines survive —
a soft break is content), and `CitationChip` emits a U+2060 WORD JOINER on **both** sides of
the chip (`CITATION_CHIP_JOINER`, exported from `citation-chip.tsx`), because an atomic inline
like the chip's inline element is a legal break point under UAX #14 even with no whitespace around it.
LB11 makes the joiner glue only what is immediately adjacent — it cannot reach past a space
(LB18 still allows the break after a space), so a symmetric joiner welds `word[1].` into one
unit and adjacent chip runs like `[1][2]` into another, while normal inter-word wrapping stays
untouched. The string-level contract is pinned by `test/citation-chip.test.ts`; removing either
mechanism reintroduces orphaned chips or lone trailing periods at narrow widths.

The line under a source's name is per-type, chosen by `getSourceSecondaryLine` in
`src/lib/sources/sourceDisplay.ts` and shared by the card grid, the compact embedded row and the
citation hover preview: documents display the page range the answer actually cites (`S. 6–7`) when
the answer carries one, then a single publisher label (`p. 12` / `S. 12`), then a cleaned display
URL; web links always lead with the display URL (host kept visible, scheme/`www.`/trailing slash
stripped, middle-truncated); videos lead with a `12:34`-style position; images keep their type and
any publisher page label.
Physical PDF pages are used for outbound navigation: validated public URLs with
a `.pdf` pathname receive a positive integer `#page=` position on cards and passage
links, anchored at the lowest retrieved page. A card never shows a retrieved page span, and a single
physical page never either: the physical page is a navigation position rather than the number printed
on the page, and the span only reports how widely retrieval spread — one question about a 127-page
script retrieves chunks across all of it — so displaying it would claim that spread as the passages the
answer used. `getPageEnvelope` (`src/lib/sources/normalizeSources.ts`) derives that envelope from
every chunk of a source, not only the first: the payload has no relevance score or rank, so the lowest
and highest retrieved page are a lossless summary of the retrieval, and `getSourcePageRange` shows it
only when every chunk agrees on one publisher label. `labeledPageEnd` is derived only when every
chunk label is a plain integer and the extremes differ; any other label set keeps the first label
alone.
Cited pages are different from that envelope and win over it whenever the answer supplies them.
`extractCitedPages` reads the labelled page detail of single-index markers, and `formatCitedPageRanges`
renders only the smallest set of ranges covering exactly those pages: cited pages 2, 3 and 7 read
`2–3, 7`, never the span `2–7`. A marker covering several sources carries no page detail and is
ignored, and code fences and code spans are masked before the scan, so brackets inside code never
count. `useMessageSources` (`src/hooks/useMessageSources.ts`) scans the answer's text parts and shares
the result as `citedPageRanges` with the card grid, the compact `SourceRow` the embedded and narrow
layouts use, and the hover preview. A source the answer cites without a page detail falls back to the
single-label rule above, so it shows no page line at all when retrieval spread: only the answer knows
which passages it drew on, and the citation contract asks it to name them rather than the retrieved
span.
Source identity deliberately stays keyed on the start page, so two `doc_query` calls returning
overlapping chunks for one resource cannot split it into duplicate cards.
Original URLs remain unchanged. For a grouped video result, the normalizer retains each retrieved
passage's start, optional end and excerpt in `videoPassages`. A single-source marker such as
`[1, t. 1:30]` still renders as chip 1. `useMessageSources` checks the clock against those passages
and shares the supported positions (`citedStartSecs`) with the card and preview. Both show the
distinct cited times in order. The earliest supported time selects the excerpt; an exact displayed
start takes priority where two passages meet. Without a supported clock, the first chunk's
structured start remains the fallback. The link opens the original course page; a displayed clock
does not add a seek parameter. Answers with video clock markers cannot be captured as saved
examples because that format supports bare citation indexes only.

Legacy results remain
supported: a video position can still come from a clock- or `1m30s`-valued `labeled_page_number`
or from a `t`/`start`/`time_continue`/`#t=` parameter on the source URL (`getSourceTimestamp`).

Retrieved recording chunks may also carry a `video_frames` descriptor. The model can call
`show_video_frame` only with an `asset_id` returned by `doc_query` in the same turn and only for a
knowledge base still bound to the chatbot. A successful selection is persisted in the assistant
message. Its `placement_marker` uses the same `course-image` marker, Markdown renderer, and
`CourseImagesSection` fallback as document images. The model places it between the paragraphs it
illustrates; legacy answers without markers display selected frames below the answer. Both paths
wait for the assistant message to finish and render an enlargeable still image.
Recording citation badges, source cards, and compact source rows preview the representative frame
and cited time range on hover/focus. Numbered citations in the answer and frame caption use the
same `CitationChip` as document images: they scroll to and focus the matching entry in Sources.
The full source card or compact source row opens the external recording URL supplied during
ingestion in a new tab, preserving its timestamp fragment. Sources without a usable external URL
retain their frame preview and citation but have no recording link. Answer frames reuse `CourseImageViewer` from the course-image feature,
including zoom, Fit reset, keyboard panning, Escape dismissal, and focus restoration. There is no
inline recording player. Sources with retrieved frame metadata can show a preview even when the
model does not select a frame for the answer.

The producer publishes representative JPEGs and their manifest to a content-addressed Blob
container under `e1/v1/{frames,manifests}/sha256/...`. Full recordings remain at the lecturer's
external recording service; Chat uses the retrieved `source_url` and does not proxy, sign, or
serve recording bytes. Ingestion's explicit `citation_handle` mapping supplies this URL; an
internal reference is never turned into a fabricated recording link.

Chat checks message ownership and current KB scope before serving a selected frame or a retrieved
source preview. Explicitly disabled Quizzer bindings block inheritance from Tutor, matching the
Chat route. It reads frame artifacts on the server, enforces byte limits, and verifies SHA-256
and manifest membership. Verified Blob manifests use an in-process LRU cache with at most 32
entries, an 8 MB serialized-metadata budget, and a five-minute lifetime per entry. Storage
account, endpoint, and container are part of the cache key. Failures, JPEG bytes, and local
fixture reads are not cached. Ownership, current scope, recording/occurrence binding, and JPEG
integrity checks still run on each request. The source-video digest identifies the frame's recording; it does not
require a stored recording object. A representative frame may lie outside the cited transcript
chunk's time range. The local `CHAT_VIDEO_FRAME_STORE_PATH` adapter exists for development fixtures.
With shared-key authentication, a deployed Chat pod needs `CHAT_VIDEO_BLOB_CONTAINER`, `BLOB_STORAGE_ACCOUNT_NAME`, and
`BLOB_STORAGE_ACCESS_KEY` for the producer's frame container. In the active v3 Helm
chart, set `chat.videoBlob.accountName`, `chat.videoBlob.container`, and
`chat.videoBlob.existingSecret`; the existing Secret must contain the access key
under `chat.videoBlob.accessKeyKey` (default `BLOB_STORAGE_ACCESS_KEY`). The chart
references that Secret without storing credentials in values. Empty defaults leave
frame storage disabled; partial configuration fails template validation. This
configuration stores and serves only frame JPEGs and manifests, not recordings.
For keyless access, use the dedicated [Chat media workload identity](course-image-retrieval.md).
Inline frames, zoomed frames, and source hover previews use the same authenticated
image loader as document images, including Bearer-token fallback in embedded chats.

A bare numeric `labeled_page_number` remains a publisher page label, never seconds; other labels
such as `Kapitel IV` also remain page text. Each card's index badge mirrors the inline chip —
a bare digit in a small `bg-primary/10` rounded square (`sources-section.tsx`), not a
zero-padded `01` — so the number on the card and the `[n]` in the answer read as the same
token. Cards show only the title and locator by default; hover or keyboard focus opens a
shared tooltip with the full title and excerpt when one exists. Inline citation previews use the
same content and add the existing navigation hint. These are passive Radix tooltips, so touch
behavior remains compact cards plus the existing URL and in-page citation actions. Card titles
clamp at two lines — and note that `line-clamp-2` needs `display: -webkit-box`, so adding `block`
alongside it silently disables the clamp. All source types share one
`repeat(auto-fit, minmax(min(230px, 100%), 1fr))` grid: `auto-fit` (not
`auto-fill`) collapses empty tracks so fewer cards stretch across the whole row
and only wrap when they genuinely no longer fit. Equal-width tracks keep mixed
document/media results aligned, and the `min(230px, 100%)` floor keeps a track
from forcing horizontal overflow in containers narrower than 230px (mobile and
embedded mode).

Generated-card citations render one card per source material. Publisher labels
lead when they differ from physical PDF pages, and every disjoint page span or
exact web anchor gets its own action. Public PDF actions open the first physical
page of that span. Private, local, signed, expired, or otherwise unproven URLs
remain passive snapshots labelled unavailable. Saved-card management always
shows these references; active-recall practice hides them until the answer is
revealed.

The activity chip's four states come from the pure `getDocQueryChipState` in `tool-fallback.tsx`.
"No results" is claimed only for an explicitly empty source collection, never from the number
of displayable citations. A cancelled call leaves the
literal `'Loading...'` / `'Executing...'` placeholder from `src/hooks/useChatResponse.ts` behind as
its result, and labelling that as an empty search would be a lie.

The expanded RAG panel displays readable chunks grouped by source, with full-text disclosure,
original source links when supplied, and each chunk's own locator. `docQueryResult.ts` interprets
retrieval independently of citation eligibility. Previously excluded unnamed sources remain
unnumbered, preserving historical citation associations. Group citation badges use the shared
message source context rather than restarting numbering for each tool call.

Documents-mode `source_url` takes precedence over a safe public `reference` for navigation only;
it does not change legacy identity or deduplication. Internal ingestion endpoints and unsafe URLs
never become source links. Missing provenance stays unavailable; document text is not an origin
metadata channel. Unknown locator semantics preserve the original link without inventing a jump
target. RAG error and unknown states use friendly disclosure without raw provider payloads;
unrelated tools retain their existing fallback.

## Streamed Markdown math

`src/components/markdown-text.tsx:MarkdownTextImpl` reads the current text-part status before
rendering Markdown. While a text part is running, `src/lib/markdown/streamingMath.ts` removes only
the unmatched tail of a supported math span (`$`, `$$`, `\\(...\\)`, `\\[...\\]`, `[/inline]`, or
`[/math]`); ordinary prose before that span continues to stream. The scanner ignores escaped
dollars, currency-like `$5`, inline code, and fenced code. Once a supported opener appears, the
component disables assistant-ui's smooth text replay for that part, so the closing delimiter adds
the complete formula in one render rather than exposing raw LaTeX or a partial KaTeX parse. A
terminal or persisted message renders its full text normally, including an incomplete span from an
aborted turn.

`normalizeCustomMathTags` keeps custom and bracketed display-math fences on separate Markdown lines.
Without those boundaries, a multiline formula can consume the prose or links that follow it. The
streaming regression in `playwright/tests/Y-chat.spec.ts` pauses before a closing delimiter,
observes the DOM for raw delimiters, partial formulas, and KaTeX errors, then asserts the final
formula, surrounding Markdown, and assistant-row identity.

## Read-aloud

Assistant answers can be read aloud with assistant-ui's `ActionBarPrimitive.Speak` and `StopSpeaking` next to Copy in `src/components/thread.tsx`. The runtime's speech adapter is `LocalSpeechSynthesisAdapter` in `src/lib/speech/localSpeechSynthesis.ts`. It mirrors assistant-ui's `WebSpeechSynthesisAdapter` because that class queues its utterance before a voice can be set. Before speaking, `toSpeakableText` (`src/lib/speech/readAloudText.ts`) skips fenced code, replaces display math with a localized word, strips citation markers, and keeps inline code and inline math without their delimiters.

The privacy contract is on-device voices only. Chrome also lists network voices that send the text to Google, so `useLocalSpeechSynthesis` picks a `localService` voice for the chat locale and passes no adapter when none exists; the button is then hidden. Embedded chats never show it. Starting a new answer, switching threads, or leaving the chat stops playback.

## Voice input (on-device dictation)

Dictation uses assistant-ui's composer dictation: `ComposerPrimitive.Dictate` and `StopDictation` in `src/components/dictation-controls.tsx`, backed by `OnDeviceDictationAdapter` in `src/lib/speech/onDeviceDictation.ts`. The composer runtime merges the transcript into the existing draft, shows interim text in the input, and cancels the session on send; the adapter only translates recognizer events.

The privacy contract is on-device only. The availability probe passes `{ langs, processLocally: true, quality: 'dictation' }`, every recognition session sets `processLocally = true`, and there is no cloud fallback. No audio or transcript provenance is stored. `useOnDeviceDictation` (`src/components/dictation-context.tsx`) passes the adapter to the runtime only once the probe reports a local language pack; a downloadable pack opens an explicit install sheet first. Mobile browsers and embedded chats never probe or show the control. German chats dictate in `de-DE` (Standard German), all others in `en-US`.

Headless Chromium terminates the renderer when the availability probe runs without the media service, so under `navigator.webdriver` the probe runs only when a test polyfill sets `window.__dictationFake`. Positive support on a real browser remains a manual check.

## Localization

Chat has no locale switcher: the locale comes from the `NEXT_LOCALE` cookie and falls back to `en` ([ADR 0001](./adr/0001-chat-locale-from-cookie.md)). It is resolved **directly in the chat-local `getRequestConfig`** (`src/types/i18n.ts`). Relying on `setRequestLocale`/`requestLocale` alone produces a split brain — `<html lang>` follows the cookie while server-side `getTranslations()` stays on the default locale. Messages come from the static `messagesByLocale` map exported there, which the root layout reuses: Turbopack cannot build a dynamic-import context for a bare package subpath (`import('@klicker-uzh/i18n/messages/' + locale)`), so the dynamic form silently resolves nothing in this app. Strings live in `packages/i18n/messages/{en,de}.ts`; `apps/chat/src/types/app.d.ts` enforces en/de key parity through a `DeepIntersection`, so a missing key fails `pnpm --filter @klicker-uzh/chat check` rather than at runtime. German addressed to students is informal (`Du`/`Dein`/`Dir`), instructors are "Dozierende", and Swiss `ss` is used instead of `ß`.

Model-answer language and orthography are fixed by the runtime system-prompt policy above, not by
the UI locale or by a lecturer's stored persona prompt.

Two recurring traps in this app's strings:

- **Per-chatbot vocabulary is free-form**, so chat modes (`systemPrompts` keys) and reasoning efforts are `string`, not unions. Only the well-known values get a translation; anything else falls back to its raw name. `src/lib/config/modes.ts` holds the own-property known-mode predicate and `formatModeLabel` (used by the mode dropdown and thread-list subtitle; unknown modes fall back to their capitalized raw name), while `src/lib/config/reasoning.ts` exports `formatReasoningEffort` outright, since its three call sites want nothing but the label and had already drifted apart once. The mode dropdown shows the same localized label and description in its Radix menu, never an English-only registry description for a known mode. Either way, go through those modules so the selector and the caption under an answer cannot end up with different words for the same value. When a model registry or LiteLLM alias introduces a new effort id, add it to `KNOWN_REASONING_EFFORTS` and to both message files in the same change — otherwise the raw-name fallback leaks an English id (`xhigh` shipped that way and read "Xhigh" next to Niedrig/Mittel/Hoch until it was fixed, and `none` read "None" for the same reason). The local seeded chatbot offers Auto, GPT-6 Luna, and GPT-6 Sol, while the built-in and deployment registries retain additional models and effort ids (`none`, `minimal`). Check both registry capabilities and chatbot allow-lists before assuming a browser pass covered every effort id.
- **ICU plurals must be selected on the displayed number.** `formatCredits(1.2)` renders `1` but `Intl.PluralRules.select(1.2)` is `other`, so passing the raw float prints "1 credits". Feed `count` the rounded value the user actually sees.

## Message feedback and Langfuse

Participants rate assistant answers through `ChatMessage.rating` (`ChatMessageRating` enum, nullable — null means no vote; [ADR 0002](./adr/0002-message-feedback-as-a-rating-field.md) records why a field on the message beat a separate feedback entity). `POST …/threads/[threadId]/messages/[messageId]/feedback` scopes its lookup by participant _and_ chatbot and reports someone else's message as 404, not 403, so the endpoint cannot be used to probe which message ids exist.

A failed rating request (`chatStore.rateMessage`) rolls the optimistic vote back and surfaces an inline `role="alert"` notice next to the rating buttons ("Rating could not be saved."), which clears on the next attempt. There is still no toast — `apps/chat` mounts no `<Toaster/>` — the inline alert replaced the earlier deliberate silent revert because a silent rollback is invisible to screen-reader users and indistinguishable from a lost click for everyone else. Rapid votes are serialized per thread/message, not globally: `src/stores/ratingRequestCoordinator.ts` applies each choice optimistically, starts each request after the previous same-message request settles, and lets only the latest failed request roll the visible value back to the last confirmed database rating. The action-bar buttons intentionally bypass assistant-ui's feedback adapter so clicking the active vote can send `rating: null` and retract it without remounting the conversation.

Ratings are currently **write-only**: nothing in the repository reads them back. There is no lecturer-facing view and no GraphQL field or aggregate over `ChatMessage.rating`, so votes accumulate in the database for a consumer that does not exist yet — do not cite them as a feedback loop that lecturers can act on.

PostgreSQL remains the only rating store. Do not mirror votes to Langfuse from the request route: exact retry and ordering semantics require a durable outbox. Add analytical mirroring only after that delivery lifecycle is designed.

Chat tracing uses the Langfuse JS/TS SDK v5 and OpenTelemetry 2 through `@langfuse/otel`, `@langfuse/tracing`, `@langfuse/vercel-ai-sdk`, and `@opentelemetry/sdk-node`. This combination emits OTLP traces to `/api/public/otel/v1/traces` and is compatible with the self-hosted Langfuse v4 server line, including the deployed v4.28.1 target, according to the [Langfuse compatibility matrix](https://langfuse.com/self-hosting/upgrade/versioning). The SDK compatibility test exercises AI SDK 7 generation spans through the real Langfuse processor with an in-memory exporter, which catches the previous OTel 1.x/2.x mismatch without claiming to exercise a live server or sending test data over the network.

Tracing is a strict opt-in. It starts only when `CHAT_ENABLE_AI_TELEMETRY=true` and `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY`, and an explicit self-hosted `LANGFUSE_BASE_URL` are all present. The Helm default is disabled; staging and production enable it, and each environment reads its Langfuse keys and base URL from `secret-chat` (use a separate Langfuse project per environment). `LANGFUSE_TRACING_ENVIRONMENT` and `LANGFUSE_RELEASE` label observations for filtering and regressions.

The Helm chart requires an HTTPS URL when `chat.telemetry.baseUrl` is configured.

The exam chat (`chatAssessment`) loads the same `config-chat` and `secret-chat`, so it traces into the same Langfuse project and environment as the regular chat. Its traces carry the additional `assessment` tag; filter on it to separate exam turns. A stopped or cut-off answer also writes one metadata-only `[chat] Answer stream aborted:` warning to the production pod log, with the cause (`client`, `turn_deadline` or `unknown`), whether a first chunk arrived, and the elapsed times.

The trace contract is metadata-only: AI SDK input/output recording and media upload are disabled, image-description calls are explicitly untraced, and no participant `userId`, raw thread/message/chatbot ID, prompt, answer, tool argument/result, or image payload is exported. A deterministic pseudonymous session groups turns from one thread; the trace includes allowlisted model, routing, mode, reasoning, tool/attachment counts, lifecycle status, and response lengths. Export masking redacts Langfuse keys, bearer credentials, and data URLs as defense in depth. A privacy-preserving processor also replaces span status messages and removes exception-event attributes before Langfuse receives them; if that sanitization fails, the span is dropped. Export failures are fail-open and must never change the chat response. The batched processor owns delivery in the long-running chat process. Each traced route registers a [Next.js `after()` callback](https://nextjs.org/docs/app/api-reference/functions/after) that flushes the completed batch after the streamed response closes. The Chat image uses exec-form `CMD` so Next receives Kubernetes termination signals, and the pod allows a 90-second grace period for active requests and pending `after()` work. This does not guarantee that unbounded active requests finish before forced termination; live rollout must verify shutdown delivery.

## Document attachments

Students can attach up to three documents per message: PDF, Word (`.docx`), and `.txt`,
`.md` or `.csv` files. Parsing runs in the browser (`documentAttachmentAdapter.ts`); the file
itself is never uploaded. PDF text comes from `unpdf` in a Web Worker (`pdfText.worker.ts`) and
Word text from `mammoth`. Both load with `import()` only when a document is picked. The adapter
checks the 15 MB size cap before reading. It then cuts each file to about 20,000 tokens, estimated
as characters ÷ 4. A PDF without selectable text, such as a scan, gets a localized error, because
OCR is not supported. A PowerPoint file gets a localized message asking for a PDF export; the
adapter accepts `.pptx` and `.ppt` only to show that message. Documents work with every model, so
the attach button and the dropzone stay available when the selected model cannot read images.

The first document a student attaches opens a notice (`document-notice-modal.tsx`) about what
may be shared and where document text and rendered PDF pages go. It distinguishes the text and
visual summaries saved by KlickerUZH from page images, which KlickerUZH does not persist; it
makes no promise about provider-side retention. Declining removes the documents; accepting is remembered
in `localStorage` for that browser, not in the database, so it is a reminder rather than recorded
consent.

The extracted text travels inside the user message. `useThreadManagement` appends one block per
file after the typed question, and a file-only message gets the localized default question. Each
block starts with `--- Attached document: <name> (<pages>, shortened …) ---` and ends with
`--- End of attached document ---` (`documentText.ts`). This header is a stored format: history
returns the user message as one text string, and `RuntimeProvider.convertMessage` parses the
blocks back into `metadata.custom.documentAttachments`. The bubble then shows file chips, while
copy and the edit composer see only the question. An edit keeps the original documents unless the
student removes them. Titles (`extractThreadTitle` and the sidebar fallback), the title filter,
the history rail and exported user questions strip the blocks. Markdown export preserves
assistant answer text, mathematics and citations; it never changes the stored conversation.
Changing the header or footer wording breaks the chips of existing messages.

Data boundary: the extracted text is stored in `ChatMessage.content`, sent to the model provider,
and sent again with every later turn of the thread. The server does not limit message length, so
the client cap is a UX rule, not enforcement. Uploads stay in the thread and never enter a course
knowledge base.

### Visual review of PDF pages

When the selected model reads images (`supportsImageAttachments`), the adapter also renders every
page of a PDF with at most 10 pages (`MAX_VISUAL_REVIEW_PAGES`) as a JPEG. The worker draws each
page on an `OffscreenCanvas` at about 1,600 px on the longest side and quality 0.8 (`pdfText.ts`).
PDF.js gets an `OffscreenCanvas` factory and draws fonts as paths, because a worker has no
`document`. The pages are kept as `file` parts of the document attachment, so the image pipeline
(`images`, at most 3) never sees them. A PDF with more pages is not rendered at all.

The final decision happens at send time in `applyVisualReview` (`documentText.ts`), because the
student may switch models after attaching. Pages are sent only if the model reads images and the
whole document fits into the 10-page budget of the message, in attachment order. The block header
records the outcome as a stored meta token: `pages reviewed visually`, or `pages not reviewed
visually` with the reason (page limit, or model cannot read images). Without a reason it covers
documents kept while editing, whose pages are not sent again, and pages the browser could not
render; a render failure never blocks the text. The composer chip runs the same decision, and the
edit composer shows kept documents with the status they get without pages
(`visualReviewWithoutPages`), so each chip shows the status the message will have. A model counts as
reading images for pages only once its loaded model option says so (`selectModelReadsDocumentPages`
in `settingsStore.ts`); until then documents are read as text only and their headers say the pages were not reviewed, without claiming the model cannot read images. Page images wait in a module map in `attachmentState.ts` until
`useChatResponse` sends them as `documentPages`; they never enter the thread state, history or
Markdown export. Entries stay per message, and only the newest three are kept. `useChatResponse` takes them before
any early return and gives them back after any failure except a rejection of the pages
(`DOCUMENT_PAGES_NOT_SUPPORTED`, an invalid body, or 413), so "Try again"
sends them again; such a rejection or a switch to a model without image support drops them. When pages are dropped, `withoutPageReview` rewrites the message's document headers, so neither
the prompt nor the chip claims a review. A rendered page larger than the route's 2,000,000-character
cap counts as a render failure, so the document goes through as text.

The chat route accepts `documentPages` separately from `images`: at most 10 JPEG data URLs, each
capped at 2,000,000 characters. It returns `400` with `DOCUMENT_PAGES_NOT_SUPPORTED` when the
effective model, after any zero-credit fallback, cannot read images. On the current turn the pages
go to the model with the user message. One extra call (`document-pages-summary.hbs`) writes a
visual summary of all pages, and its cost counts toward the turn's credits like image
descriptions. If the summary call fails, nothing is stored, so an earlier summary of the same
message stays and no placeholder replaces it. The route stores only that summary, as a `ChatAttachment` row of type `IMAGE` with
both image fields `null` and the summary in `imageDescription`. History routes load attachments
with `IMAGE_ROW_FILTER`, so the row never shows as an image. Later turns, and a regenerated answer
for the same message, append it as `[Visual summary of the attached document pages: …]`, a marker
the input-context prompt (`input-context.hbs`) explains next to the image descriptions. The
`null` image fields are the only marker of this row kind; a dedicated `ChatAttachmentType` value
would make it explicit at the cost of a migration.

Data boundary: the page images go to the model provider for the current turn and the summary call,
but are not stored. The summary is stored with the message and sent with every later turn.

Clicking a document chip, in the composer, the edit composer or a sent message, opens
`DocumentPreviewModal`. A PDF still in this tab opens in the browser's own PDF viewer from an
object URL; other files show the extracted text with a link to the original. Sent messages keep
their originals in an in-memory map in `attachmentState.ts`, keyed by message ID and document
position and bounded to the newest 20 and 50 MB in total; an edit copies the entries of kept documents. The original
file is never uploaded or stored, so after a reload the preview shows the stored extracted text,
which is what the model received.

## Client-state gotchas

- **Zustand async actions must set fallback state in `catch`**, not just log — otherwise the UI hangs in loading state on network errors.
- **Cancel persistence lives in `onAbort`, not `onEnd`.** The chat route's `onEnd` returns early after an abort (ai@7 still flushes it when ≥1 step completed, and letting it run overwrote the partial answer and rewrote its credits). `onAbort` persists the streamed partial text/reasoning and charges the summed per-step cost; when nothing streamed (a pure tool-call first step), it persists the completed steps' tool calls instead — `partialContent` already contains completed steps' text, so the two content sources are mutually exclusive by design.
- **Stopped turns carry a persisted `chat-stopped` data marker, not a string.** `buildAbortedAssistantContent` (`src/lib/server/persistedAssistantContent.ts`) always ends aborted content with `{ type: 'data', name: 'chat-stopped', data: {} }` (marker-only when nothing streamed), so a reloaded thread can tell a stopped turn from a completed one without any user-facing text in the database; the client renders it via `ChatStoppedPart` (localized notice plus a retry that uses the assistant-ui reload path, so retrying creates a sibling version instead of a duplicate turn), `isStoppedWithoutText` (`message-parts-state.ts`) switches marker-only turns to error-style chrome (no rating, no reload), and the history rail maps the marker to the `partial` status. On the client, the `AbortError` branch in `useChatResponse` writes the stopped turn into **both** `messages` and `allMessages` one macrotask after assistant-ui's `cancelRun` resync (which itself defers via `setTimeout(0)`) — an earlier write is clobbered by that resync. Empty-text assistant turns are filtered out of outgoing request bodies so a marker-only turn never reaches the model as an empty assistant message. Known edge: a zero-content abort can outrun server persistence entirely, so its in-session marker-only turn has no server row and disappears on reload.
- **Run-state announcements come from a dedicated sr-only live region** in `thread.tsx`, driven by a `lastRunOutcome` store field rather than `isRunning` alone — cancel clears `isRunning` before the abort settles, so without the outcome field a stop would announce as a completion. The thinking indicator deliberately carries no `role="status"` to avoid double announcements.
- **Edited-message image hydration** needs the persisted source message id (`attachmentSourceMessageId`) distinct from the fresh local message id (`src/hooks/useThreadManagement.ts`, `src/stores/chatStore.ts`).
- **`ComposerPrimitive.AttachmentDropzone` must wrap both normal and edit composer roots** — it owns the drag/drop capture that prevents native browser file navigation (`src/components/thread.tsx`).
- **Login redirects**: `src/app/noLogin/page.tsx` must pass an **absolute** chat URL as the PWA login `redirect_to`; a relative path makes the PWA redirect to its own domain and 404.
- **Embedded Manage dock**: the Manage launcher portals a labelled, non-modal complementary region to `document.body`. It leaves `#__app` interactive, moves focus to its close control on open, preserves close and Escape in loading/recovery states, and restores launcher focus on close. Keep the iframe mounted across ordinary close/reopen so the in-session conversation survives.
- **Static assets need a middleware allowlist entry.** `src/middleware.ts` matches `/:path*` and passes through only `/noLogin`, `/KlickerLogo.png`, `/user-solid.svg`, `/_next…`, `/api…`, and `/favicon…`. Any other file added to `apps/chat/public/` is redirected to the login page for requests without a valid participant token (authenticated participants still get it served) — assets referenced from unauthenticated pages like `/noLogin` therefore break silently, so add new public files to that allowlist in the same change.
- **Do not put user-facing English in the store.** `chatStore` maps the API's generic enrolment 403 to `null` so the notice component can render its localized default; substituting a readable English sentence in the store makes the translated fallback unreachable.
- **Thread-row edit/delete need the row active first on touch** (`thread-list.tsx`): the buttons are `hidden` and only reveal via `group-hover`/`group-focus-within`, which touch has neither of, so a touch user must tap the row (making it active, which also sets `inline-flex`) before the edit/delete buttons appear. Accepted friction, not a bug — leave as is.
- **Thread deletion is a two-step confirm on the same button** (`thread-list.tsx`): first click turns the trash icon into a destructive-styled "Delete?" pill (aria-label switches to the confirm wording), second click deletes. The confirm state reverts on a 4s timeout, Escape, pointer leaving the row, focus leaving the row, or starting a rename — the state machine is the pure `transitionDeleteConfirm` in `thread-list-state.ts` so vitest can pin it without a DOM. `data-cy="chat-thread-delete-button"` stays on the button in both states.
- **Streaming failures need both client and server evidence**: a client-side generic error bubble does not distinguish a provider failure from a response-pipe failure. For staging smoke tests, correlate the browser request time with the chat pod logs and check for `failed to pipe response`, `stream.error`, and `stream.finish` before changing ingress timeouts or model routing. A provider connection that drops mid-answer reaches `onError` because `chatModelProvider.ts` turns the broken stream into an error part; the AI SDK alone would break the response without calling `onError` or `onAbort`, leaving the assistant message `IN_PROGRESS`.
- **Message edits must go through the edit composer's own send** — `messageRuntime.composer.send({ startRun: true })` in `thread.tsx:EditComposer`. The public `threadRuntime.append()` normalizes a `null` parentId to "last message in the current path" (vendor `toAppendMessage`), so submitting an edit through it turns a root-message edit into a brand-new turn instead of a sibling branch and the branch pager (`branch-picker.tsx`) never shows. `startRun: true` is required because the vendor's own change gate compares only composer text/attachments and cannot see the kept-original-attachment state this app tracks outside the composer; the app-side `canSubmit` is the real change gate.

## Scoped KB retrieval

The chat route derives the enabled knowledge-base id from the authenticated chatbot in PostgreSQL; it never accepts a client-supplied KB id. `src/services/mcpClients.ts` passes that id with the chatbot and session context only to the configured `KB` MCP server. For rollout and rollback compatibility, the new Chat runtime recognizes that server by its reserved `KB` name even when the persisted row still has its legacy auth type. It sends the short-lived scoped token in `X-Doc-Query-Scope-Token` by default, while preserving a configured transport bearer in `Authorization` when the `KB` row has one. A scope-only `KB` row remains supported for explicitly standalone deployments; shared multi-tenant deployments must provide the transport bearer required by the service ingress. Without an enabled binding, complete signer configuration, or the exact KB server, KB tools stay unavailable while other MCP servers continue to load.

`src/lib/server/docQueryScopeToken.ts:signDocQueryScopeToken` signs a five-minute ES256 token with `DOC_QUERY_SCOPE_PRIVATE_KEY`, `DOC_QUERY_SCOPE_KID`, `DOC_QUERY_SCOPE_ISSUER`, and `DOC_QUERY_SCOPE_AUDIENCE`. Claims bind `kb_id`, `chatbot_id`, session subject, and a unique `jti`; participant identity is intentionally absent. Scope-token requests carry the scoped bearer in `X-Doc-Query-Scope-Token` and retain `Authorization` only for transport authentication; they never use the legacy `Chatbot-ID` header for retrieval scope. Existing participant-JWT MCP authentication is unchanged.

The staging isolation verifier keeps positive and negative evidence asymmetric:
positive markers may appear in returned source references or chunk content, but
each `foreign.forbidReferences` marker must identify a stable
`source.reference` unique to the foreign corpus. Never use a shared subject
term as negative evidence; related courses can legitimately retrieve the same
terminology without crossing the signed knowledge-base boundary.

The assistant UI registers the retrieval card through `src/components/tools-ui/rag-tool-ui.tsx:RAGToolUI`. Its registration uses `src/services/mcpScope.ts:DOC_QUERY_TOOL_NAME` (`KB_doc_query`), matching the namespaced runtime tool name. The card is localized through `pwa.chatbot.retrieval` and renders only a generic failure state; raw retrieval-service errors must never reach participants.

## Testing

Start the self-contained devcontainer with
`devrouter ensure . --profile chat,ai,mcp`. `post-start.sh` then starts the
seeded local MCP fixture. Benibot's Tutor and Explainer configurations point to
`http://localhost:1417/mcp` and allow `doc_query`; Quizzer therefore inherits
the restricted Tutor binding automatically. The runtime namespaces the tool
as `KB_doc_query`; if discovery does not return that tool, Quizzer fails closed
while Tutor and Explainer retain their optional-retrieval behavior. Keep Auto
Mode selected, then prompt Benibot with “Use
the local MCP tool to test the integration. Search for
`portfolio diversification` and tell me the exact marker it returns.” The
end-to-end pass requires a completed tool call, `KLICKER_LOCAL_MCP_OK` in the
non-empty answer, and the `synthetic-course-material.pdf` source card. Keep
Auto Mode selected and require the tool result, answer, and source to remain
after reloading the thread. Use direct GPT-6 Luna only to isolate the router
from the model/tool path. The fixture is synthetic wiring evidence only; it
does not validate retrieval quality or a deployed MCP server.

To try personal cards locally, add `personal-card-generation` to
`FEATURE_FLAGS_FORCED_ON` and set `CHAT_TURN_LIFECYCLE_WRITES_ENABLED=true`:
without a claimed attempt Chat offers no cards. The participant must also have
confirmed the account data-use notice. Ask for one comparison card on a fixture
topic and accept the plan. Require the plan to stay visible as accepted and the card to
offer separate Save and Discard actions with its page references. Discard it,
reload and require the discarded state to persist. This proves local wiring,
not retrieval quality.

The optional `LOCAL_MCP_FIXTURE_FILE` (default
`project/_local/local-mcp-fixture.json`, gitignored) adds a second draft
identity with its own document corpus. The isolated bootstrap creates and
validates that identity in the same seed transaction; an unconfigured or
drifted identity fails closed instead of widening the fixture.

Pure-logic vitest lives in `apps/chat/test/` (safe without services); `apps/chat/vitest.config.ts` mirrors the `@/*` alias from the app tsconfig — keep them in sync. The runner is `environment: 'node'` with no jsdom/testing-library, so component behavior is tested by extracting the decision logic into pure modules next to the component (`message-parts-state.ts`, `thread-list-state.ts`) — follow that pattern rather than adding a DOM environment. The whole suite shares **one fork** (`singleFork: true`), so a `vi.stubGlobal` is process-global: the config sets `unstubGlobals: true`, but that only restores before each _test_ — the next file's module **import** still sees whatever the previous file's last test left stubbed (a leaked `window`/`URL` once broke zustand-persist feature detection and `new URL` in unrelated files, order-dependently). Any file stubbing environment-shaped globals (`window`, `URL`, `document`) must also clean up itself with `afterEach(() => vi.unstubAllGlobals())`. `message-parts.test.ts` owns disclosure-state rules, while `persisted-assistant-content.test.ts` owns the provider-error redaction boundary. E2E coverage is Playwright-only (`playwright/tests/Y-chat.spec.ts`).

`history-rail.test.ts` pins active-path order, adjacent user/assistant pairing, orphan messages, complete text, stable message anchors, exclusion of reasoning/tool/error part landmarks, and running/partial/error states. Browser verification must additionally exercise desktop tick activation, the mobile history-trigger/dialog flow, complete-text popovers, focus, current-entry highlighting, rapid navigation, and EN/DE rail labels; the seeded local app can prove the navigation and error states without an upstream model key.

The `Chatbot Source Citations` block in that spec exercises the citation pipeline against real persisted tool-call parts: card ordering and count, dedupe across two doc_query calls, a valid `[n]` rendering as a citation chip/link while an out-of-range marker stays literal, compact cards with hover/focus previews for cards and inline citations, click-scroll without navigation, all four activity-chip labels with their icon gating, the composer hint in both standalone and embedded mode, and the message timestamp. Seed tool results in the raw MCP envelope shape (`result: { content: [{ type: 'text', text: '<json>' }], isError }`) — that is what production sends, and `convertApiMessageToMessage` hoists `isError` to the part. Put more than one tool-call part on a single message only when you mean to: `message-parts.tsx` wraps two or more adjacent ones in a collapsed group that a test must expand first.

The chat package uses Turbopack for development, test, and production builds
(`apps/chat/package.json:scripts`). For a production-readiness gate, run the package check,
the package Vitest suite (`pnpm --filter @klicker-uzh/chat test:run` — the package has no
plain `test` script), and the package production build in the worktree's devcontainer.
The live reasoning/tool/credit matrix additionally needs a configured model key; without one,
those checks remain an explicit environment-gated follow-up rather than an unverified claim.

The chat Playwright fixture can emit `textChunks` through a delayed browser
`ReadableStream` with `chunkDelayMs`, and can pause after a chosen text delta
with `pauseAfterTextChunk` until the test explicitly releases it. The streaming stability regression in
`playwright/tests/Y-chat.spec.ts` captures the assistant row before later deltas arrive and
asserts that the same DOM node remains mounted; the rating regression performs the same identity
check across an optimistic feedback update. These checks target remounts, which are the visible
flicker signal, rather than treating a successful final answer as proof that the conversation
stayed stable.

For mobile UI verification, use a real Chromium mobile emulation or Android
Chrome and check the focused composer, the visible conversation tail, and every
primary icon control with the keyboard both closed and open. A desktop screenshot
does not prove the `dvh`/keyboard behavior.

Primary mobile controls use at least 44px touch targets and shrink only when the
primary pointer is a fine, hover-capable pointer; this includes the composer,
sidebar/header actions, mode options, message actions, and scroll-to-bottom
control. A stream failure is a message callout with a localized, labeled retry
action that uses the existing assistant-ui reload path, so retrying truncates
the failed branch instead of adding a duplicate user turn. Keep the retry and
duplicate-turn behavior in the mobile smoke matrix.

The suite runs as its own step in `.github/workflows/test-unit.yml`, whose path
union covers `apps/chat/`, its shared packages, and the grading, markdown, and
util suites consolidated into the same job. The workflow builds Prisma, types,
grading, and util once before the four suites because
`test/modelRegistryParity.test.ts` imports the backend registry from
`packages/graphql/src/services/chatbots.ts`, whose first line is a runtime prisma-client
import ([Testing](./testing.md)).

> **Do not run `pnpm --filter @klicker-uzh/chat check` while the devcontainer dev stack is up.** `check` is `next typegen && tsc --noEmit`, and typegen rewrites the same `.next/` the running dev server owns: from the next `✓ Compiled` line onward every chat route returns a bare Next 404 with nothing in `/tmp/dev.log`, including routes that just served 200. It is not a code bug — restart with `devrouter ensure .` from the host. Typecheck before the browser pass, not during it.

## Independent graph inputs

The knowledge base owns RAG and graph projections with independently operated
workflows. Klicker submits source references and expected raw content hashes;
the graph worker extracts those sources through the document-processing service.
It requires no ingestion reader, operation lookup or shared admission flag.
Successful graph completion checks source freshness and pending deletion before
publication while retaining measured costs. See
[independent input ownership](./adr/canonical-ingestion-input-ownership.md).

A dynamic URL can change between downloads. The expected-hash check rejects that
input before graph generation but cannot recover earlier bytes; parsing may
already have incurred cost. Producer-owned immutable raw snapshots and automatic
parser-only freshness remain deferred. Parser changes require an explicit rebuild.
The owner's `ai-beta` access and lecturer controls govern
student graph retrieval. Map interaction and retrieval quality remain separate
acceptance checks.

## Optional retrieved-figure visual inspection

The server-only `CHAT_COURSE_IMAGE_VISION_ENABLED` experiment is default-off.
It requires an effective model with `supportsImageAttachments` and scoped course
image retrieval. See [Course image retrieval](./course-image-retrieval.md#optional-model-inspection-of-figure-pixels)
for configuration, preview limits, lifecycle checks, privacy boundaries and the
unchanged description-only fallback. It does not enable image display by itself.
