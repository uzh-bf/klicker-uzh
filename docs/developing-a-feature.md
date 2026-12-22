---
type: Playbook
title: Developing a Feature
description: The full-stack feature lifecycle step by step, with routing to the page or skill for each step.
timestamp: '2026-12-22'
tags:
  - workflow
---

# Developing a Feature

**Work back-to-front, and run codegen as part of every API step.** For a compact example, read commit `ff61d9bc7` (#4951, a read-only feature); commit `38c92d035` (#4958) adds a migration, mutations and service tests.

## The lifecycle

1. **Design first.** Nail the domain vocabulary ([Domain Model](./domain-model.md)): which activity type, which user population, gamification impact, which auth layer guards it, what i18n strings and test level it needs.
2. **Schema/data change** (only if needed): edit the split Prisma schema, then migrate → sync → generate ([Data & Migrations](./data-and-migrations.md)). Update seeds if e2e needs the fixture — remember the three seed paths are independent.
3. **Shared types**: extend `packages/types` when frontend and backend share a shape.
4. **API**: Pothos object/field in `packages/graphql/src/schema/`, logic in `services/`, three-layer auth (`t.withAuth` + `withPermission`) ([GraphQL API Layer](./graphql-api-layer.md)).
5. **Ops + codegen**: add `Q*/M*/S*/F*.graphql`, run codegen, and commit what [Client operations and codegen](./graphql-api-layer.md#client-operations-and-codegen) lists.
6. **Frontend**: page/component per app conventions ([Frontend Conventions](./frontend-conventions.md) — or [Chat Platform](./chat-platform.md) for apps/chat), i18n de+en, `data-cy` on new interactive elements, gate by flags/permissions alone.
7. **Tests**: level per [Testing](./testing.md).
8. **Verify before PR**: `pnpm run check:all` + `pnpm run build` + targeted tests + browser evidence (`npx agent-browser`) for UI. Assess documentation needs per [User documentation](#user-documentation).
9. **PR**: conventional-commit title (squash-merge). Production runs from `v3-ai`, so work that ships next targets `v3-ai`. See [Integration branches](./ci-and-deployment.md) for how the branches relate.

## User documentation

`apps/docs` explains tasks to each page's readers: tutorials serve lecturers and students; technical pages, such as self-hosting or API guidance, serve operators and developers. Before deciding whether an update is needed, search `apps/docs` for the affected feature or field and inspect the relevant pages.

Update the nearest relevant page in the same PR when:

- Readers need guidance to use a new or changed capability, follow a workflow, or understand a default or restriction.
- Existing guidance becomes wrong or materially incomplete, including descriptions of a fixed bug or an obsolete workaround.
- Readers must take action or need warnings about effects on existing content, access, or grading.

A fix restoring behavior that the UI and documentation already imply usually needs no user-documentation edit. Internal refactoring, validation changes, or additional tests do not by themselves require one. When the reason for leaving user docs unchanged is non-obvious, explain it briefly in the PR.

Write the smallest useful guidance in the reader's terms, at the existing page's level of detail. Explain what readers can do, how to choose, and what consequences matter. Include defaults, exact limits, or warnings when they inform a realistic decision, prevent a likely error, or protect existing work. Prefer field help for routine input guidance; avoid duplicating validation rules without a task-related reason. Technical detail is appropriate when the page's intended readers need it to perform their task.

Keep change-specific implementation, storage, legacy preservation, and test evidence in the PR or plan; put durable, non-obvious engineering contracts in `docs/`. If compatibility changes require users to act or affect their existing work, document those consequences in `apps/docs` as well.

## Review reality

Automated reviewers (Copilot/CodeRabbit/SonarCloud/claude-code-review) flag many false positives. Before "fixing" a finding, check whether guards or fallbacks already exist — confirm against the actual code, not the bot summary.

## Skills for each step

Procedural, task-shaped guidance lives in [.agents/skills/](../.agents/skills/): environment bring-up and diagnosis (`klicker-environment-doctor`), feature design (`klicker-feature-design`), API work (`klicker-graphql-api`), schema/data work (`klicker-data-model`), UI work (`klicker-frontend-ui`), test routing and pre-PR verification (`klicker-testing-verification`), e2e authoring (`klicker-playwright-e2e`), browser verification (`agent-browser`), and wiki upkeep (`klicker-wiki-maintenance`).
