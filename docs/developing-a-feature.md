---
type: Playbook
title: Developing a Feature
description: The full-stack feature lifecycle step by step, with routing to the page or skill for each step.
timestamp: '2026-12-22'
tags:
  - workflow
---

# Developing a Feature

**Work from the database to the frontend, and run code generation as part of every API step.** Commit `ff61d9bc7` (#4951) is a compact example of a read-only feature. Commit `38c92d035` (#4958) adds a migration, mutations and service tests.

## Key points

- Settle vocabulary, authorization and test level before you write code.
- Each step has one owning page. Follow the link instead of copying a pattern from old code.
- Branch from `v3-ai` and target `v3-ai`. Production images are built from it.
- Every visible change needs German and English text, `data-cy` hooks and browser evidence.
- Update `apps/docs` in the same PR when readers need new guidance or existing guidance becomes wrong.

## The lifecycle

1. **Design.** Settle the [domain vocabulary](./domain-model.md), the affected users and activity types, the authorization layer, the effect on points and XP, the texts, and the test level.
2. **Schema**, only if needed. Edit the Prisma schema, migrate, sync and build ([Data and migrations](./data-and-migrations.md)). The three [seed paths](./data-and-migrations.md#seeds) are independent, so update the one that your tests use.
3. **Shared types.** Extend `packages/types` when frontend and backend share a shape.
4. **API.** Add the field in `packages/graphql/src/schema/` and the logic in `services/`, with the [three authorization layers](./graphql-api-layer.md#three-layer-authorization).
5. **Operations.** Add the `.graphql` file, generate, and commit what [Client operations and codegen](./graphql-api-layer.md#client-operations-and-codegen) lists.
6. **Frontend.** Follow the [Frontend conventions](./frontend-conventions.md), or [Chat platform](./chat-platform.md) for `apps/chat`. Show or hide a feature by flag and permission only, never by a count.
7. **Tests.** Choose the level with [Testing](./testing.md#which-level-for-which-change).
8. **Verification.** Run `pnpm run check:all`, `pnpm run build` and the focused tests. Add browser screenshots for visible changes (`npx agent-browser`).
9. **Pull request.** The title must be a conventional commit, because squash merges use it. [CI and deployment](./ci-and-deployment.md) explains how the branches relate.

## User documentation

`apps/docs` explains tasks to its readers. Tutorials serve lecturers and students. Technical pages serve operators and developers. Before you decide whether an update is needed, search `apps/docs` for the affected feature or field and read those pages.

Update the nearest page in the same PR when:

- readers need guidance to use a new or changed capability, or to understand a default or restriction;
- existing guidance becomes wrong or clearly incomplete, for example when it describes a fixed bug or an old workaround;
- readers must act, or need a warning about effects on content, access or grading.

A fix that restores the behavior which the UI and documentation already imply needs no edit. Neither do refactoring, validation changes or tests on their own. If the reason for leaving the documentation unchanged is not obvious, give it in the PR.

Write the smallest useful guidance, in the reader's words and at the level of detail of the page:

- Say what readers can do, how to choose, and which consequences matter.
- Include defaults, limits and warnings only when they inform a decision, prevent a likely error or protect existing work.
- Prefer help text at the field for routine input rules.

Implementation details and test evidence belong in the PR or the plan. Durable engineering contracts belong in `docs/`. If a compatibility change affects readers' existing work, describe that in `apps/docs` too.

## Review findings

Automated reviewers report many false positives. Check a finding against the code before you fix it, in particular whether a guard already exists.

## Skills for each step

Step-by-step procedures live in [.agents/skills/](../.agents/skills/):

| Step                    | Skill                          |
| ----------------------- | ------------------------------ |
| Broken environment      | `klicker-environment-doctor`   |
| Design                  | `klicker-feature-design`       |
| Schema and data         | `klicker-data-model`           |
| API                     | `klicker-graphql-api`          |
| UI                      | `klicker-frontend-ui`          |
| Tests and pre-PR checks | `klicker-testing-verification` |
| End-to-end tests        | `klicker-playwright-e2e`       |
| Browser verification    | `agent-browser`                |
| Dependency overrides    | `klicker-dependency-overrides` |
| This wiki               | `klicker-wiki-maintenance`     |
