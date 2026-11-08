---
type: Frontend Conventions
title: Frontend Conventions
description: Shared conventions for manage, pwa, control, and auth — design system, Apollo with generated ops, i18n, Formik, data-cy, and CSP rules.
timestamp: '2026-09-03'
tags:
  - frontend
---

# Frontend Conventions

**Every user-visible string is TWO edits, and every interactive element gets a `data-cy`.** New text goes into BOTH `packages/i18n/messages/de.ts` and `en.ts` under the matching namespace, or one locale silently falls back. New buttons/inputs get a `data-cy` attribute — it is the single test hook consumed by Playwright (`playwright.config.ts` sets `testIdAttribute: 'data-cy'`, so `page.getByTestId(...)` reads it). There is no `data-testid` anywhere; don't introduce one.

Scope: `frontend-manage`, `frontend-pwa`, `frontend-control`, `auth` — all Next.js **pages router**. `apps/chat` is the app-router exception with its own conventions: [Chat Platform](./chat-platform.md).

Course overview headers keep the participant count beneath the course name so metadata does not compete with actions. Keep the contextual action primary and place low-frequency actions in one labelled overflow menu. Keep the visible buttons and overflow trigger in one action cluster; let that cluster wrap across viewports without separating or shrinking the ellipsis control or duplicating controls (`apps/frontend-manage/src/components/courses/CourseOverviewHeader.tsx`).

Icon-only element-card actions follow the same cluster rule with an accessible-name and tooltip contract of their own. The `@uzh-bf/design-system` 4.1.8 `Tooltip` is not usable for this: its `TooltipTrigger` renders the Radix trigger around the children and exposes no `asChild` option, so wrapping an existing `Button` or `Dropdown` with it nests interactive controls (`node_modules/.pnpm/@uzh-bf+design-system@4.1.8_*/node_modules/@uzh-bf/design-system/src/Tooltip.tsx:Tooltip`, `.../src/ui/tooltip.tsx:TooltipTrigger`). Do not use title-only disclosure.

The valid repository pattern for an icon-only action is one non-interactive relative wrapper that keeps exactly one existing interactive child and adds one presentational tooltip:

1. The wrapper is a `span.group relative inline-flex` that never intercepts clicks and never becomes focusable.
2. The existing interactive child keeps its own accessible name (`aria-label` reusing the action label), its `data-cy`, callbacks, ordering, availability, and disabled state unchanged.
3. The tooltip is a sibling `span` with `role="tooltip"`, `pointer-events-none`, and no `tabIndex`; it is revealed by the CSS classes `group-hover` and `group-focus-within` only.

The element card uses this pattern for every visible icon action and for the overflow trigger, whose Dropdown trigger contains the ellipsis plus a localized `sr-only` label (`apps/frontend-manage/src/components/elements/IconActionTooltip.tsx:IconActionTooltip`, `apps/frontend-manage/src/components/elements/Element.tsx:Element`). The sort-order toggle applies the same wrapper with the label of the _next_ action, so an ascending list discloses "Sort descending" and flips on activation (`apps/frontend-manage/src/components/elements/ElementListSorting.tsx:ElementListSorting`).
The element-card preview is the only place that projects Markdown to plain text: the normal library uses a visible two-line preview, while an open activity wizard uses a one-line preview and horizontal icon actions to keep the selectable library dense. Both previews must go through `markdownToPlainText` and into `Ellipsis.previewContent` so they show readable text without raw formatting controls, while the hover/focus tooltip must keep rendering the original stored Markdown via the `Markdown` component (`apps/frontend-manage/src/components/elements/Element.tsx:Element`, `packages/markdown/src/plainText.ts:markdownToPlainText`).

Assessment participant administration follows that rule: managers reach the dedicated invitation page from the course overflow menu (`CourseOverviewHeader.tsx:courseActionMenuItems`). The page parses CSV files with a small dependency-free browser parser only after file selection, then sends typed rows through generated GraphQL operations (`apps/frontend-manage/src/components/courses/participantInvitations/ParticipantInvitationCsvUpload.tsx:handleFileSelection`). The canonical browser-generated template contains only `email,matriculationNumber`; uploaded files may use comma or semicolon delimiters and supported matriculation-header aliases, but required semantic headers must be unique and every non-empty record must match the header width. Reject malformed quoting locally while preserving server-side per-row email errors and partial success. The affiliation notice is advisory: only a verified Swiss Edu-ID affiliation can establish the identity match, so do not infer or enforce affiliation from a domain suffix. Keep per-row import failures visible, show `PENDING` and `ACCEPTED` as distinct table states, and expose deletion only on pending rows (`ParticipantInvitationsTable.tsx:ParticipantInvitationsTable`).

Assessment report exports intentionally keep one browser-side artifact:
`apps/frontend-pwa/src/components/insights/assessmentResults/exportReport.ts:createAssessmentReport`
creates the self-contained HTML used by both report actions. **View report**
opens the blob directly; **Save as PDF** opens the same blob in a guarded popup
and invokes the browser print dialog only after the report has loaded. The
document title includes the human report title and course name, so the browser
can suggest a course-specific PDF filename. Print CSS sets A4 portrait pages,
keeps the SVG chart and accessible histogram table, and compacts the QR and
metadata blocks without changing the on-screen report. QR rendering and popup
navigation have bounded failure paths so export cannot remain stuck on a
spinner.

Assessment comparison charts treat privacy-preserving score ranges as
categorical groups. Render equal-width bars in the export and verification
surfaces, highlight the group containing the student's score, and retain the
exact range/count table for accessible detail. Show percentile as a 0–100
ruler with a marker at the student's inclusive percentile rank; do not imply
that the score groups form a normal or continuous distribution. The comparison
remains omitted below the existing cohort threshold and in interim reports
issued before the course end date. Every report issued after the course end
includes a comparison. While the student's own claims are unchanged, the active
post-end report is reused even if peer scores change, so two reports cannot be
differenced to infer a single peer's change. The stored V1 report contract is
unchanged.

## Next.js tooling

- All five Next.js 16 apps use Turbopack for development and `build:test`. Auth exposes `dev:webpack` as a fallback if its Pages Router login page stalls during a cold Turbopack compile in the monorepo. Auth and chat use Turbopack for production. Control, manage, and PWA keep Webpack only for production while `@ducanh2912/next-pwa` generates their service workers. Each script selects exactly one bundler; never combine `--webpack` with `--turbopack`.
- The shared Next config derives the active checkout root from its own module URL and passes it to both `turbopack.root` and `outputFileTracingRoot`. This keeps standalone output correct in nested Git worktrees.
- Run lint through each app's `eslint .` script. Next.js 16 removed `next lint` and the `eslint` block from `next.config`.
- Each app's `check` script runs `next typegen` before `tsc --noEmit`. Keep generated `next-env.d.ts` ignored but included in `tsconfig.json`, together with `.next/types/**/*.ts` and `.next/dev/types/**/*.ts`; Next owns and rewrites these files. Control, Manage, and PWA use `tsconfig.check.json` only for raw package checks so stale `.next/dev/types` cannot duplicate fresh Pages Router validators. Next builds use the canonical `tsconfig.json`; Next 16 filters development validators on its production typecheck path. Auth and Chat use their main config for both checks and builds.
- TypeScript 6 path mappings use explicit relative targets such as `./src/*`; do not restore a package-level `baseUrl`. Manage and PWA retain a narrow `public/*` → `./public/*` mapping for their existing bare rank-image imports (`apps/frontend-manage/tsconfig.json`, `apps/frontend-pwa/tsconfig.json`).
- `auth`, `frontend-control`, `frontend-manage`, and `frontend-pwa` use Pages Router i18n. `chat` is App Router and passes `includeI18n: false` to the shared config.
- Generated PWA service-worker, Workbox, fallback, and worker bundles are ignored by each PWA app's flat ESLint config. Do not lint or commit them.

## Components and styling

- **Local fonts**: all five Next.js apps load Source Sans 3 through
  `packages/shared-components/src/font.ts`; Chat and Manage also use JetBrains
  Mono. Both families use package-local WOFF2 assets. Keep the existing exports
  and CSS variables when changing typography, and keep production builds
  independent of external font services. Upstream versions, licenses, and asset
  hashes live beside the files in
  `packages/shared-components/src/fonts/PROVENANCE.md`.
- **Design system first**: `@uzh-bf/design-system` provides `Button`, `Modal`, `FormikTextField`, `H1–H4`, `toast`, etc. Design-system components take the test hook as a prop: `data={{ cy: 'save-button' }}`; raw elements use a plain `data-cy` attribute.
- **Tailwind v4, CSS-first**: no `tailwind.config.js` — theme tokens live in each app's `globals.css` (`@theme` block, `--color-uzh-blue`, shadcn-style tokens) and the design system is scanned via `@source "../node_modules/@uzh-bf/design-system/src"`. Conditional classes via `twMerge`.
- **Shared components** (`packages/shared-components`): Loader, DataTable, question renderers, Leaderboard, charts, evaluation. **Deep-import** them (`@klicker-uzh/shared-components/src/Loader`) — there is no barrel index.
- **Animations**: `motion` (declared as a dependency of `packages/shared-components`) powers the shared Leaderboard — podium rise-in, FLIP rank reordering on score changes, and staggered row entry. Gate every motion animation on `useReducedMotion()` from `motion/react`; keep durations at or below 0.5s. For app-local animation needs, prefer the Tailwind v4 `--animate-*` tokens already defined in each app's `globals.css` (e.g. `animate-fade-in`) or the installed `tw-animate-css` utilities over adding another JS animation dependency.
- Function components with hooks only; PascalCase files; app-local components under `src/components/` with relative imports.
- Clickable rows must ignore events from marked interactive subtrees so opening a dropdown or modal cannot also trigger the row navigation.
- Async Formik submit handlers must return or await their mutation promise so `isSubmitting` remains active and users cannot navigate away before the save completes.
- Generated-element review is an inbox, not a second element editor. Render drafts as a compact semantic table with explicit open, kept, and discarded states; resolve the pinned original source title and kind from the build and pair it with citation page ranges rather than showing normalized `.md` artifact names. Render a stored source URL as a link only when it parses to an HTTP or HTTPS URL; otherwise keep the source title as plain text. Open one draft in the canonical `ElementEditForm`, default its status to Review, and make Keep an atomic persistence action. Discarded drafts stay visible and restorable, while kept rows link to the ordinary Element editor. Keep the old batch save control only when an accepted-but-unsaved legacy draft requires recovery.
- Custom modal drawers must use a neutral element with `role="dialog"` and `aria-modal="true"`, connect the launcher with `aria-controls`, `aria-expanded`, and `aria-haspopup="dialog"`, trap keyboard focus, and restore focus on close. When the drawer lives beside the page root, portal it to `document.body` and make the page root `inert` plus `aria-hidden` while open; restore the exact previous state on cleanup. The participant course-chat drawer implements this contract in `apps/frontend-pwa/src/components/chatbot/CourseChatDrawer.tsx`.
- A non-modal assistant dock must use a labelled complementary region, omit modal semantics and focus trapping, and leave the page root interactive and exposed to assistive technology. Connect its launcher with `aria-controls` and `aria-expanded`, move focus into the dock when it opens, keep Escape and the close control available across embedded origins, and restore focus to the launcher on close. Below the desktop breakpoint, the dock becomes a full-viewport modal sheet: trap focus and mark only the app-content sibling inert and `aria-hidden`, then restore its exact state on close or when the breakpoint changes. Persist desktop dimensions only from the desktop layout so mobile clamping does not overwrite the lecturer's preferred size. `apps/frontend-manage/src/components/assistant/ManageAssistantWidget.tsx` follows this pattern so lecturers can keep working in Manage beside the dock.
- For a cross-origin assistant iframe, a validated child handshake is the readiness signal; `load` alone is not sufficient. After a bounded deadline, say that loading is taking longer rather than claiming failure, keep the current frame alive for a late handshake, and offer a remount retry. Reserve failure copy for an actual iframe error. Every recovery state keeps close and Escape available and labels a standalone fallback as a new conversation without the current page context.
- Keep the closed Manage assistant launcher as a compact icon-only control in the bottom-right viewport corner without reserving global Layout padding. List pages with controls at the bottom use local collision clearance: leave horizontal space beside the launcher on desktop and only the necessary bottom space on compact layouts. Clamp both stored and default desktop dimensions to the current viewport, and treat browser storage as an optional enhancement so privacy settings cannot prevent the dock from opening (`apps/frontend-manage/src/components/Layout.tsx:Layout`, `apps/frontend-manage/src/pages/index.tsx:Index`, `apps/frontend-manage/src/pages/activities.tsx:Activities`).
- Manage assistant actions that cross the Chat iframe boundary must use the validated parent origin and identity-only payloads. The parent owns same-origin editor navigation, closes the dock before routing, and validates the positive integer element id; standalone Chat does not expose the Manage-only action.
- **Pinned list controls**: pagination / entries-per-page controls must never scroll away with their list. On a page, make the container `flex flex-col`, give the scrolling list its own `min-h-0 flex-1 overflow-y-auto` child, and keep the pager a `flex-none` sibling below it (`pages/index.tsx`, `pages/activities.tsx`). When the list itself scrolls, the same result-range summary the pager shows must also render above the scroll boundary, derived from the same calculation and values (`pages/index.tsx`, `apps/frontend-manage/src/lib/resultRange.ts:computeResultRange`). Inside the design-system `Modal` — whose content is itself `overflow-y-auto` — neutralize that with `className.content: 'overflow-visible'` and cap the list with `max-h-[...] overflow-y-auto` so it is the single scroll boundary (`ExistingElementSelectionModal.tsx`, `courses/CourseVerifiableCredentialsModal.tsx`).

### Domain-specific creation actions

- Keep activity creation choices compact at desktop widths: use concise hover/focus tooltips associated through `aria-describedby`, switch from two columns on smaller desktops to four columns only when space permits, and leave the longer linked explanation inside the first wizard step. A button tooltip must be a non-interactive sibling because the design-system tooltip owns its own button trigger (`apps/frontend-manage/src/components/activities/creation/CreationButton.tsx:CreationButton`, `apps/frontend-manage/src/components/activities/creation/SuspendedCreationButtons.tsx:SuspendedCreationButtons`).
- Keep the element-creation action in one stable location above the library filters. It is primary in the normal library and secondary while an activity wizard is open, when the library cards also use their compact presentation. Keep the activity-creation strip dedicated to activity choices and the wizard navigation dedicated to Back, Cancel, and Continue or Save. Opening and closing the element modal must preserve the active wizard (`apps/frontend-manage/src/pages/index.tsx:Index`, `apps/frontend-manage/src/components/activities/creation/WizardNavigation.tsx:WizardNavigation`).
- Use ICU `one`/`other` variants for count-bearing action labels, based on the displayed count. Give semantically distinct actions separate outcome-specific `data-cy` selectors (`apps/frontend-manage/src/components/activities/creation/AddStackButton.tsx:AddStackButton`).
- When a disabled final action has a recoverable dynamic reason, announce it from a persistent polite status region that exists before swapped wizard steps. Keep the visible reason adjacent to the action and associate it through `aria-describedby` (`apps/frontend-manage/src/components/activities/creation/liveQuiz/LiveQuizWizard.tsx:LiveQuizWizard`, `apps/frontend-manage/src/components/activities/creation/WizardNavigation.tsx:WizardNavigation`, `apps/frontend-manage/src/components/activities/creation/liveQuiz/LiveQuizQuestionsStep.tsx:LiveQuizQuestionsStep`). This is a local activity-wizard convention, not a general tooltip or validation abstraction.
- Activity-creation recovery snapshots are scoped to the signed-in user's shortname, creation mode, activity type, and source identifier. They store versioned form values plus any page-owned library-element selection, but never edit-mode state; malformed or incomplete snapshots are discarded before they can be offered. The wizard passes recovered selection back to the page so the library and wizard stay synchronized (`apps/frontend-manage/src/lib/activityWizardRecovery.ts:saveWizardSnapshot`, `apps/frontend-manage/src/lib/activityWizardRecovery.ts:loadWizardSnapshot`, `apps/frontend-manage/src/pages/index.tsx:Index`).
- Normal library element creation opts into draft-preserving dismissal: pristine forms close immediately, while a dirty form is flushed to `autosave-element-creation` synchronously and the modal closes only after the raw store entry exactly matches the current values; a failed or mismatched write keeps the modal open with the values intact and shows an error toast. Only the library create caller passes this flag, so edit, duplicate, and template creation keep their Escape-disabled default (`apps/frontend-manage/src/pages/index.tsx:Index`, `apps/frontend-manage/src/components/elements/manipulation/ElementEditForm.tsx:ElementEditForm`, `apps/frontend-manage/src/components/elements/manipulation/ElementEditModal.tsx:ElementEditModal`).

- Element type choices must be explained before selection: render every option as the existing type label plus a concise authoring description derived from `apps/docs/docs/tutorials/supported_element_types.mdx`, keep the type label as the select's `shortLabel` so the selected trigger stays compact, and preserve the existing values, ordering, and `select-question-type-*` `data-cy` hooks. Normal library creation additionally shows one paired-language notice that the type cannot be changed after creation; edit, duplicate, and template creation keep their existing semantics (`apps/frontend-manage/src/components/elements/manipulation/useElementTypeOptions.ts:useElementTypeOptions`, `apps/frontend-manage/src/components/elements/manipulation/ElementInformationFields.tsx:ElementInformationFields`).
- Element status choices use one paired-language option source across create/edit and batch selects. Each menu option shows the status label with its advisory meaning, while `shortLabel` keeps the selected trigger compact. Status filters keep one-line labels and disclose the same descriptions through hover/focus tooltips associated with `aria-describedby`. Preserve the `DRAFT`, `REVIEW`, `READY` values and order, the `READY` creation default, manual control, read-or-higher status-change permission, and stable selectors (`apps/frontend-manage/src/components/elements/manipulation/useStatusOptions.ts:useStatusOptions`, `apps/frontend-manage/src/components/elements/tags/FilterItem.tsx:FilterItem`, `apps/frontend-manage/src/components/elements/manipulation/batchOperations/ElementStatusCard.tsx:ElementStatusCard`).
- The question library distinguishes a genuinely empty library from narrowed zero-result states. True empty shows first-use guidance and routes its Create Element action through the same page-owned recovery-aware handler as the toolbar. Search-only and filter-only states expose only their matching recovery; a combined state exposes both and each action preserves the other narrowing cause. Keep the search input and applied query page-owned so external recovery clears both; apply non-empty searches after 300 ms of inactivity, let Enter apply immediately, and show a localized query error with Retry before stale results (`apps/frontend-manage/src/pages/index.tsx:Index`, `apps/frontend-manage/src/components/elements/ElementList.tsx:ElementList`, `apps/frontend-manage/src/components/elements/ElementListSearch.tsx:ElementListSearch`).
- A Boolean that must be decided explicitly stays unset (`boolean | undefined`) until the user chooses: render it as a design-system `RadioGroup` with stable Yes and No `data-cy` hooks, convert the radio string to a real boolean at the UI boundary, and never let `undefined` reach the mutation — no `?? false` fallback, Save disabled while unset, and keyboard/form submission blocked independently (`apps/frontend-manage/src/components/user/SuspendedFirstLoginModal.tsx:SuspendedFirstLoginModal`).
- Batch operations that propagate element changes into activities default to off. Keep selected-element column headings visible, put each propagation consequence beside and programmatically associate it with its switch, and keep template propagation disabled until the lecturer explicitly enables activity-instance propagation (`apps/frontend-manage/src/components/elements/manipulation/batchOperations/SelectedElementsList.tsx:SelectedElementsList`, `apps/frontend-manage/src/components/elements/manipulation/batchOperations/ElementInstanceUpdatesCard.tsx:ElementInstanceUpdatesCard`).
- Answer-bearing print/export views need two independent gates: hide their launcher unless the loaded object reports exact ownership, and enforce the same owner requirement on the API. Keep answer legends screen-only, label printed decoys neutrally, and use `crypto.getRandomValues` rather than `Math.random` when random placement is an anti-cheat measure.

## Markdown and Video Embeds

- Chemistry notation uses KaTeX's `mhchem` extension (`\ce` for formulae and
  reactions, `\pu` for units). Shared Markdown, Chat, and Docs register the
  extension independently. Keep their KaTeX dependencies aligned and load local
  package CSS and fonts at each application root. Preserve the existing math
  delimiters, sanitize-before-render order, and disabled KaTeX trust. This does
  not provide `chemfig`, molecule drawing, or a general TeX compiler.

- **Plain-link trigger**: Any plain, unformatted markdown link labelled `video` or `embed` (case-insensitive, trimmed) with a supported URL is rendered as a responsive iframe. The player uses a block-styled phrasing wrapper so links keep the original interception behavior inside paragraphs, lists, headings, and tables without producing invalid `<p><div>` markup. Formatted labels, unsupported hosts, malformed IDs, and other link labels stay regular links.
- **YouTube URLs**: Allowlisted `youtube.com/watch`, `youtu.be`, and `youtube.com/embed` links are supported. Video IDs must contain exactly 11 valid characters.
- **Kaltura URLs**: MediaSpace, legacy `entryId` / `partner_id` / `uiConfId`, and PlayKit `/p/{partnerId}` / `/uiconf_id/{uiConfId}` forms are supported. Entry IDs require `0_` or `1_` plus 8 alphanumeric characters; partner/UI configuration defaults to `106` / `23449004`. Generic Kaltura origins intentionally normalize to the UZH SWITCHcast player for now.
- **Player behavior**: YouTube and Kaltura render immediately with the original 16:9 responsive dimensions, accessible provider title, lazy loading, and fullscreen support. The ratio comes from Tailwind v4's native `aspect-video` utility; the legacy `@tailwindcss/aspect-ratio` plugin is not loaded in the PWA, Manage, or Control apps because it conflicts with the native utility.

## Data fetching

Apollo Client with **generated documents only** — `import { UserProfileDocument } from '@klicker-uzh/graphql/dist/ops'`; never inline `gql`. Standard query guard: `if (!data?.field) return <Loader />`. Exception for refetchable lists: render a skeleton only while `data` is still undefined and keep the previous list mounted during refetches, so updates never unmount the list or reset scroll (`apps/frontend-pwa/src/components/common/LiveQuizLeaderboard.tsx`). Mutations declare `refetchQueries`. New/changed ops require the codegen ritual ([API layer](./graphql-api-layer.md)). Server state lives in Apollo cache; local state in React hooks. The PWA additionally uses **localforage** as an offline side-channel for live-quiz answers (`apps/frontend-pwa/src/components/liveQuiz/storageHelpers.ts`).

## Knowledge-base management

The lecturer routes `apps/frontend-manage/src/pages/resources/knowledgeBases.tsx:KnowledgeBasesPage` and `apps/frontend-manage/src/pages/resources/knowledgeBases/[id].tsx:KnowledgeBasePage` mount the buildless `@klicker-uzh/kb-management` package inside the authenticated manage layout. The dynamic detail route uses `getServerSideProps`; its arbitrary database ids are resolved per request rather than through empty build-time paths. Keep reusable KB UI in that package rather than duplicating it in the host app.

`apps/frontend-manage/src/components/common/Header.tsx:Header` shows Chatbots beside Courses. Knowledge Bases appears in Resources with a localized Beta features badge. Generate elements is an action in the element library. Chatbot authoring additionally requires Catalyst entitlement and full-access or account-owner scope; local seed setup grants these capabilities to the test lecturer. The complete client and server gate contract lives in [Feature Flags](./feature-flags.md#active-flags).

The catalog uses server search and cursor-driven “load more” rather than loading all owned KBs. The detail page keeps metadata/metrics separate from `packages/kb-management/src/components/KnowledgeBaseResourceList.tsx:KnowledgeBaseResourceList`, which owns server search plus design-system type/status filters, selection, confirmed bulk deletion, the source inspector, and contextual Ingest/Retry/Re-ingest/Delete actions. While any loaded row is `QUEUED`/`PROCESSING`, the two-second interval fetches page zero plus pages known to contain active rows and runs a full loaded-window walk every tenth tick. Cursor or page-length drift triggers an immediate full walk. Promise-only polls use `ApolloClient.query` with `no-cache`; generation fencing, the latest loaded-count ref, and shared cache merge preserve the loaded window and remove rows from selection when they become active. Show indeterminate real-operation progress and safe-to-leave messaging rather than invented percentages.

The detail resource workspace presents that loaded window as a semantic design-system table with source, material category, operation, serving, update, selection, and contextual action metadata. Use one `+ Add resource` action that opens the chooser for Website or Document; keep Video visibly unavailable until its ingestion contract exists. Keep destructive resource deletion in the row overflow menu, and preserve the explicit inspector Ingest action for resources that are only `ADDED`. When a file upload has requested its ticket, keep the chooser open and non-dismissible until upload confirmation or a terminal failure.

File rows expose `Replace file` in their overflow menu; URL rows do not. The replacement modal first selects one supported file and then requires the explicit `Replace and ingest` action. Confirmation keeps the resource id, title, and material category, immediately queues the new canonical source, and leaves the previous AI-serving version available until success. Explain before confirmation that the prior source file is deleted best-effort and cannot be restored; after a queue failure, refresh the row so the lecturer can use its ordinary retry action without uploading again.

Material category is a controlled single-select with `Unclassified`, `Course content`, and `Administrative`. Creation forms submit the selected value, while the inspector can update an existing resource without changing its source or ingestion state. The category filter is server-backed and does not change the complete-KB ingestion summary. That summary reports resources needing ingestion, failed resources, and in-progress resources across the whole KB, even when the table is paginated or filtered. `Ingest all` opens one confirmation, asks the server to reconcile the complete KB, and reports queued, retried-failed, already-current, already-in-progress, and queue-failure counts; it never refreshes an already-current URL and never fabricates progress percentages.

The inspector loads the owner-checked five-attempt history lazily. Full attempt history must stay outside the two-second list poll. Lecturer-facing failure detail is localized from stable status/error codes; raw platform messages are not rendered. Transport tuning is not user-controlled. Changes must preserve EN/DE messages, `data-cy` hooks, keyboard/focus behavior, and browser evidence for desktop plus 390 px mobile states, including search/filter, selection/confirmation, empty, active, ready, failed, and replacement-cutover feedback where affected.

KB and resource deletion dialogs explain the two observable phases: the item disappears immediately, while stored files and the external index are removed in the background. Success toasts confirm removal from the lecturer view without claiming that external cleanup has already completed.

KB mutations and their follow-up refreshes are separate outcomes (`packages/kb-management/src/refreshAfterMutation.ts:refreshAfterMutation`). Once a mutation succeeds, show its success state and close/reset the form even if a best-effort list or metrics refresh fails; log that refresh error without converting the successful mutation into an error toast or a retryable mutation.

The KB file picker exposes only the production ingestion contract: PDF, TXT, and MD up to 25 MiB. Markdown is uploaded as `text/plain`; do not re-add DOCX/PPTX until the external ingestion platform supports them. Stable quota error codes are localized rather than exposing worker messages.

`packages/kb-management/src/components/KnowledgeBaseChatbotBindings.tsx:KnowledgeBaseChatbotBindings` owns the single-enabled-KB binding UI. Replacing an existing chatbot binding requires an explicit warning step; detach is available from the current KB. `apps/frontend-manage/src/components/resources/chatbots/ChatbotDetails.tsx:ChatbotDetails` shows the reciprocal linked-KB state or an actionable no-KB warning, and `ChatbotKnowledgeBaseSetup.tsx` connects, replaces, disconnects, or creates and connects a KB from the chatbot side. Bindings are not part of the chatbot revision, so a change applies to a published chatbot immediately; the chatbot setup and the KB bindings panel both warn about that for published chatbots. The chatbot list and the KB list summarize material readiness through `KBMaterialsReadiness`: a resource counts as available while it has a serving revision, even when a newer revision is processing or has failed. That summary covers retrieval only and says nothing about question generation. A KB created there is proposed in the chatbot course's language (`en` English, `de` German) when the suggested subject serves it. After creating a KB there, the lecturer lands on its detail page with `?chatbotId=`, which renders a back link only when the id matches one of the lecturer's own chatbots; if the connection fails, the created KB stays selected with a Retry connection action instead of prompting a second creation. In the other direction, the KB bindings link to `/resources/chatbots?createForKb=`, which opens chatbot creation only after `getKb` confirms the lecturer owns that KB, requires an explicit course choice when several courses are eligible, and connects the KB to the new chatbot.

The detail metrics distinguish visible data, quota usage, upload reservations, pending asynchronous cleanup, unknown-size conservative reservations, and linked consumers. Do not present tombstoned storage as already released or treat derived values as mutable counters.

`packages/kb-management/src/components/KnowledgeGraphPanel.tsx:KnowledgeGraphPanel` is the lecturer-facing graph lifecycle boundary. It exposes the per-KB opt-in, standard/high estimate, maximum reservation, billing mode, reservation status, remaining quota, worst-case balance, settled cost, actual token/request usage, and the localized safe status state. Quota amounts use the persisted quota currency, while historical build cost uses its recorded build currency; a persisted quota currency/limit mismatch makes the cost configuration unavailable until reconciled. The rebuild action stays disabled while the KB is opted out, the global graph switch leaves cost configuration incomplete, or a build is active. Display billing and reservation statuses through localized labels rather than raw enum values or backend status prose, keep provider credentials out of the client, and preserve the `data-cy` hooks for the switch, cost block, status, and rebuild action.

The shared graph viewer keeps fixed hooks for search input/submit, search results, loaded nodes, loaded relationships, details close, expand, zoom, fit, reset, and retry actions. Node and relationship identifiers remain content, not selector names; combine the fixed hook with accessible name or visible text when a test must distinguish one item.

The course Practice Quiz overview is the shared participant and LTI entry point
for the Practice Pool and individual quizzes. Keep it visible when exactly one
quiz is published. Render the Practice Pool promotion as a semantic link only
when `SelfDocument` identifies the current user as an authenticated
`Participant`; loading, error, missing-self, anonymous, temporary, and lecturer
states fail closed. Individual published quiz links remain available to every
user state already permitted to access them.

Practice sessions complete back into the course practice context instead of
the application home. The Practice Pool returns to its overview with a
round-complete notice and refetches so the next start uses the server-side
spaced repetition order; only the per-round UI progress resets, the recorded
responses stay untouched. A finished individual quiz routes back to the course
Practice Quiz overview; embedded quizzes keep their in-place completion panel.

The manage Elements and Activities lists use the shared `Pagination` control
with finite `10`, `20`, and `50` page sizes plus an opt-in `All` value. `All`
keeps the active filters and sort, resets to page 1, omits `numEntries` and
`offset`, and hides page navigation. It loads the current filtered result and
does not select records; the existing list checkbox remains the explicit
select-all action. Page-size preferences accept only those four values when
read from local storage. The Elements page renders the same start/end/total
summary above its scrolling list and in the pager, both fed by the shared
range calculation. The question library filter sidebar lets several groups
remain open at once, marks each group whose values are applied with a localized label, and
keeps Status open by default (or Used in activity when a course/activity
filter selects it). The verification-record modal keeps the shared
control's default opt-out because its backend fetch remains capped at 100
records (`apps/frontend-manage/src/components/common/Pagination.tsx:Pagination`,
`apps/frontend-manage/src/pages/index.tsx:Index`,
`apps/frontend-manage/src/pages/activities.tsx:Activities`).

Assessment participant invitations use the same control with finite `10`, `20`,
and `50` page sizes and no `All` option. The page requests the additive
`assessmentParticipantInvitations` operation with `numEntries` and `offset`,
shows the server-provided total, and resets to page 1 after an import or delete.
CSV selection rejects files above 1 MiB and imports above 200 data rows before
submitting a mutation (`apps/frontend-manage/src/pages/courses/[id]/assessment/invitations.tsx:AssessmentParticipantInvitations`).

Escape Room clients render the attempt, timer, hints, lockout, and available stage from server snapshots. The local monotonic countdown only animates between refetches. Group Activities reuse this contract with one shared attempt: the routed `groupId` accompanies start and hint requests so the server can verify the exact membership, and `apps/frontend-pwa/src/components/groupActivity/GroupActivityStack.tsx:GroupActivityStack` submits only the current stage, shows cleared stages read-only from `stageDecisions`, offers hints only for the current stage, and keeps read-only content visible; the page polls details while the attempt is in progress. Live Quiz Escape Room blocks require explicit start, show only the server-returned current question, refetch after accepted responses and lifecycle actions, and scope stored answer state to the attempt identity so a lecturer reset cannot restore stale input. Lecturer monitoring uses the server-provided participant or group roster and mode-specific reset identity.

## i18n (next-intl)

Namespaces are per-app plus `shared` (`shared`, `auth`, `pwa`, `manage`, `control`). Usage: `useTranslations()` without a namespace argument and full-path keys — `t('manage.settings.userSettings')`, `t('shared.generic.cancel')`; `t.rich` for markup. Messages load per page via `getStaticProps`; the plugin is wired in each `next.config.mjs` (`createNextIntlPlugin`).

## Forms

**Formik + Yup** (not react-hook-form). Design-system `Formik*` field components bind by `name`. Existing modals (e.g. `apps/frontend-manage/src/components/sharing/TransferOwnershipModal.tsx`) are the template.

## Gotchas absorbed from experience

- **Feature flags gate alone.** Don't combine a flag with data-dependent counts (`flag && count > 0`) — that creates chicken-and-egg visibility problems.
  - **Legacy active preview fields:**
    - `privatePreview` (User-profile level): Gates advanced beta features such as knowledge-base management, element/activity sharing, microlearning, and administrator panels. Managed via the admin page (`apps/frontend-manage/src/pages/admin.tsx`). The KB service reads the database value per request, so disabling it does not require re-login.
    - `publicPreview` (User-profile level): Retained in Prisma and the public GraphQL schema, but no longer selected by Manage's user-profile query or used for learning analytics.
  - `@klicker-uzh/feature-flags` is the shared GrowthBook integration. The `ai-beta` and `learning-analytics` flags default to false. Manage leaves analytics controls visible but disabled when `learning-analytics` is off. Use stable internal actor IDs for targeting. Browser evaluation is presentation state, while a backend-enforced feature entitlement is an additional fail-closed condition that never replaces role, scope, or resource permissions. See [Feature Flags](./feature-flags.md), [ADR 0008](./adr/0008-use-growthbook-for-feature-flags.md), and [ADR 0038](./adr/0038-backend-enforced-feature-entitlements.md).
- **CSP `frame-ancestors` is set at the proxy, never in Next.js middleware.** Middleware CSP breaks `_next/data` routes in production builds (known Next.js bug). Production: HAProxy ingress annotations (`haproxy.org/response-set-header` in `deploy/charts/klicker-uzh-v3/templates/ingress-*.yaml`) with environment-specific parent origins in `deploy/env-uzh-{stg,prd}/values.yaml`; local: Traefik `customResponseHeaders` (`util/traefik/rules_{docker,wsl}.yaml`). Use exact HTTPS origins for external LMS instances and reserve the PWA-only `*.localhost` wildcard for local development parents.
- **Embedded PWA messaging**: use a parent-initiated `postMessage` handshake to capture `event.origin`; no `'*'` target origins and no second per-platform allowlist in page code — embedding permission is enforced by ingress `frame-ancestors`.
- **Local embed testing**: deployed PWA CSP allows HTTPS parents under `*.localhost`; the `util/embed-harness/` origin is plain HTTP on `127.0.0.1`, so it must still target the branch-local PWA (`http://127.0.0.1:3101/...`) rather than production.

## Verification

UI changes are verified in a real browser (`npx agent-browser` for agents — see [Getting Started](./getting-started.md) agent addendum) with before/after screenshots, not by reading the JSX.
