---
type: Frontend Conventions
title: Frontend Conventions
description: Shared conventions for manage, pwa, control, and auth — design system, Apollo with generated ops, i18n, Formik, data-cy, accessibility, and CSP rules.
timestamp: '2026-12-22'
tags:
  - frontend
---

# Frontend Conventions

**Every user-visible string is two edits, and every interactive element gets a `data-cy`.** Add new text to both `packages/i18n/messages/de.ts` and `en.ts`, or one locale silently falls back. `data-cy` is the only test hook; Playwright reads it through `getByTestId`. Do not introduce `data-testid`.

Scope: `frontend-manage`, `frontend-pwa`, `frontend-control` and `auth`, all Next.js **pages router**. `apps/chat` uses the app router and has its own rules: [Chat Platform](./chat-platform.md).

## Key points

- Use the design system first, Tailwind v4 utilities second, and no new UI library.
- Load data only through generated GraphQL documents, and keep the old list visible while it refetches.
- Forms use Formik and Yup. Await the mutation in the submit handler.
- Icon buttons need an `aria-label`. Disabled final actions say why they are disabled.
- Embedding rules (`frame-ancestors`) belong at the ingress, never in Next.js middleware.

## Next.js tooling

- All apps use Turbopack for development and `build:test`. Control, Manage and PWA keep Webpack for production, because `@ducanh2912/next-pwa` generates their service workers. Never combine `--webpack` with `--turbopack`.
- Run lint through each app's `eslint .` script. `next lint` no longer exists.
- `check` runs `next typegen` before `tsc`. Control, Manage and PWA check with `tsconfig.check.json`, so that stale `.next/dev/types` cannot duplicate the fresh route types.
- Path mappings use explicit relative targets (`./src/*`). Do not restore `baseUrl`.
- The shared config derives the checkout root from its own location, so standalone output also works in nested worktrees.
- Generated service-worker bundles are neither linted nor committed.

## Components and styling

- **Design system first:** `@uzh-bf/design-system` provides `Button`, `Modal`, `Formik*` fields, headings and `toast`. Its components take the test hook as `data={{ cy: 'save-button' }}`; raw elements use `data-cy`.
- **Tailwind v4 has no config file.** Tokens live in each app's `globals.css` (`@theme`). Use `twMerge` for conditional classes.
- **Shared components** have no barrel file. Import `@klicker-uzh/shared-components/src/Loader` directly.
- **Fonts** are local WOFF2 files in `packages/shared-components`. Production builds must not depend on a font service.
- **Animations:** prefer the `--animate-*` tokens. Every `motion` animation respects `useReducedMotion()` and stays at or below 0.5 s.
- Function components only, PascalCase files, app-local components under `src/components/`.

## Data fetching

Use Apollo Client with **generated documents only**, for example `UserProfileDocument` from `@klicker-uzh/graphql/dist/ops`. Never write inline `gql`. New or changed operations need code generation ([API layer](./graphql-api-layer.md)).

The standard guard is `if (!data?.field) return <Loader />`. For lists that refetch, show a skeleton only while `data` is undefined and keep the old list mounted, so that the scroll position survives.

The PWA also stores live-quiz answers in `localforage`, so they survive going offline (`apps/frontend-pwa/src/components/liveQuiz/storageHelpers.ts`).

## i18n (next-intl)

Call `useTranslations()` without a namespace and use full keys: `t('manage.settings.userSettings')`. Use `t.rich` for markup. Messages load per page through `getStaticProps`. Select ICU plurals on the number that is displayed.

## Forms

**Formik and Yup**, not react-hook-form. `Formik*` components bind by `name`.

- Return or await the mutation in an async submit handler, or `isSubmitting` ends too early and users can leave before the save.
- A yes/no question that needs a deliberate answer stays `undefined` until the user chooses. Disable saving and never fall back with `?? false`.
- Batch operations that change published activities are off by default, with the consequence stated beside the switch.

## Interaction patterns

- **Icon-only actions:** the design-system `Tooltip` renders its own trigger, so wrapping a `Button` nests interactive controls. Use `IconActionTooltip`: a non-focusable wrapper, the unchanged button with its own `aria-label`, and a presentational tooltip next to it. A `title` attribute alone is not enough.
- **Clickable rows** ignore events from marked interactive children, so opening a menu does not navigate.
- **Pinned pagination:** the list scrolls and the pager does not. Give the list `min-h-0 flex-1 overflow-y-auto` inside a `flex flex-col` parent. Inside a design-system `Modal`, set `className.content: 'overflow-visible'` and cap the list height, so there is only one scroll area.
- **Modal drawers** need `role="dialog"`, `aria-modal`, a focus trap, and focus restored on close. Make the page root `inert` while open. `CourseChatDrawer.tsx` is the reference.
- **The Manage assistant dock** is a labelled region, not a modal, on desktop: no focus trap, and the page stays usable. Below the desktop breakpoint it becomes a modal sheet.
- **Cross-origin iframes** are ready after a validated handshake, not after `load`. If it takes long, say so and offer a retry, but do not report an error. Messages to the parent use its validated origin and carry only identifiers.
- **Disabled final actions** show the reason next to the button and link it with `aria-describedby`.
- **Empty states** distinguish "nothing exists yet" from "the filter matches nothing", and offer only the recovery that applies.
- **Markdown previews** in lists go through `markdownToPlainText`. The tooltip renders the original Markdown.

### Element library and activity wizard

- The wizard and the library share the selected elements. Recovery snapshots are scoped to user, mode, activity type and source, and never contain edit-mode state (`activityWizardRecovery.ts`).
- Closing a changed element-creation form saves a draft first and stays open when the write fails. Edit, duplicate and template forms cannot be closed with Escape.
- Generated drafts open in the ordinary `ElementEditForm`. There is no second editor.
- An element type cannot be changed after creation. The form says so before the choice.

### Assessment pages

- The invitation CSV has the header `email,matriculationNumber`. It is parsed in the browser with limits of 1 MiB and 200 rows. Rows that fail on the server stay visible.
- **Comparison charts protect privacy.** They show score ranges as categories, disappear below the cohort threshold and before the course ends, and an issued report is reused even when other students' scores change. Otherwise two reports could reveal one person's score.
- "View report" and "Save as PDF" use the same self-contained HTML (`exportReport.ts:createAssessmentReport`).

### Practice pages

The course practice overview is the entry point for participants and LTI users, so keep it visible with a single quiz. The Practice Pool link appears only for an authenticated `Participant`. Finished sessions return to this overview, except in embedded quizzes.

## Markdown and video embeds

- A plain link labelled `video` or `embed` with a supported YouTube or Kaltura URL becomes a player. Any other label, host or malformed ID stays a link. Kaltura links always use the UZH SWITCHcast player.
- Chemistry uses KaTeX `mhchem` (`\ce`, `\pu`). Shared Markdown, Chat and Docs register it separately, so keep their KaTeX versions aligned. Sanitize before rendering and keep KaTeX trust off.
- `aspect-video` is Tailwind's native utility. Do not load the old `@tailwindcss/aspect-ratio` plugin, which conflicts with it.

## Flags and preview fields

- **Feature flags gate alone.** `flag && count > 0` hides a feature from the people who should create the first item. See [Feature flags](./feature-flags.md).
- `privatePreview` on the user profile still gates sharing, the catalog and user groups in the UI. Administrators set it on the admin page.
- `publicPreview` remains in the schema but no longer controls anything in Manage.

## CSP and embedding

- **Set `frame-ancestors` at the ingress, never in Next.js middleware**, where it breaks `_next/data` routes in production builds. Production uses the HAProxy annotations in `deploy/charts/klicker-uzh-v3/templates/ingress-*.yaml`; local development uses `util/traefik/rules_*.yaml`.
- List exact HTTPS origins for external LMS instances.
- Embedded PWA messaging starts with a `postMessage` from the parent, which provides `event.origin`. Never send to `'*'`.
- `util/embed-harness/` runs on plain HTTP and works only with a local PWA.

## Verification

Check UI changes in a real browser with before and after screenshots. See the [agent addendum](./getting-started.md#agent-addendum).
