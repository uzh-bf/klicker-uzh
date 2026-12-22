---
type: Operations
title: CI & Deployment
description: PR gates, sync PRs, image builds, the release flow, staging promotion, Helm deployment contracts, and what is NOT in this repo.
timestamp: '2026-12-22'
tags:
  - ci
  - deployment
---

# CI & Deployment

**Production renders `deploy/` from `v3` but runs images tagged on `v3-ai`.** ArgoCD drives every deployment; its `Application` definitions live in the infrastructure repository. In this repo: the chart (`deploy/charts/klicker-uzh-v3/`, internally still named `klicker-uzh-v2`, with a chart version that lags the repo version), per-environment values (`deploy/env-uzh-stg`, `deploy/env-uzh-prd`), Stakater **Reloader** annotations that restart pods on config or secret changes, and a PreSync migration hook.

Related pages: [Public ARM64 CI runners](ci-runners.md) for the self-hosted pool, priority lane and WarpBuild overflow, and [Shared OCR runtime](ocr-runtime.md) for the AI review engine.

## Key points

- Changes flow from `v3` to `v3-ai`, and from there to `v3-audit` and `v3-adaptive-learning`. Bots open the sync PRs. Merge those with a **merge commit**, never with squash.
- Features target `v3-ai`. Many workflows and shared actions still run from `v3`, so a change to them takes effect only once it is there.
- A `deploy/` change must reach both `v3` and `v3-ai`, or images and manifests do not match.
- Every push to an integration branch runs the full validation. A PR runs what its changed paths need.
- Staging moves only when all evidence exists for the exact commit. Production moves when the image tags in `deploy/env-uzh-prd/values.yaml` change on `v3`.
- Database migrations run before each rollout. A failed migration stops the deployment.

## Draft sync PR maintenance

`maintain-draft-sync-prs.yml` maintains the forward pairs `v3` -> `v3-ai`, `v3-ai` -> `v3-audit`, and `v3-ai` -> `v3-adaptive-learning`. Each sync PR's head is a bot-owned branch `sync/<source>-into-<target>-<sha10>`, never the source branch itself: GitHub's "Update branch" button and web conflict edits write to a PR's head, and with a source-branch head one click once merged `v3-audit` back into the production branch.

On every run, for each pair, the controller:

1. Skips a pair whose open PR still has the source branch as head (`legacy`). Closing that PR lets the next run migrate the pair.
2. Advances an open sync PR to the current source tip. A head that maintainers changed is never reset; the source is merged into it. A merge conflict is reported as `conflict` with one comment naming the blocked source SHA. The PR can still look mergeable into its target, so check for that comment before merging.
3. Otherwise opens a draft when the source has commits and a non-empty diff absent from the target. If a branch of that name exists at another commit, it reports `stale-branch`; delete the branch to let the next run proceed.

What maintainers and agents need to know:

- Resolve conflicts on the sync branch, mark ready, and merge with a **merge commit**. Ready PRs keep tracking the source, so decide on the latest synchronized head.
- The controller owns the whole PR body (a generated changelog) and overwrites edits on the next run. Report verification elsewhere; to change the format, change `sync-pr-changelog.cjs`.
- It never force-updates a branch, never writes source or target branches, and never merges. Closing a sync PR does not pause maintenance.
- It runs from `v3` after Check codebase completes on any source, target or sync branch, whatever the result. Completion is a wakeup, not a merge-readiness signal. Controller changes take effect once merged into `v3`.
- Drafts skip staging image builds and Playwright; marking ready runs full validation.

For manual reconciliation, dispatch from `v3`. Preview is the default:

```bash
gh workflow run maintain-draft-sync-prs.yml --ref v3 -f dry_run=true
gh workflow run maintain-draft-sync-prs.yml --ref v3 -f dry_run=false
```

Writes use the `SYNC_PR_BOT_TOKEN` secret: a fine-grained token for this repository with Contents, Pull requests, and Workflows read/write. Workflows write is needed because GitHub refuses ref updates that carry `.github/workflows` changes without it. `GITHUB_TOKEN` is not enough, because its updates start no push workflows.

### Sync direction guard

`sync-ancestry-guard.yml` rejects `v3-audit` and `v3-adaptive-learning` history in `v3-ai`. Every pull request into `v3-ai` and every push to it fails when the new head contains the downstream root commit pinned in `DOWNSTREAM_ROOTS`. Once `v3-ai` contains it, every later pull request fails too, until recovery removes it.

The guard checks commit ancestry only, so a cherry-picked copy of downstream work passes. `v3-ai` history in `v3` is not checked, because [ADR 0007](adr/0007-reintegrate-v3-ai-behind-feature-flags.md) plans to fold `v3-ai` back into `v3`.

Recovery from a back-merge that already landed is a force push of the target to its last good SHA, not a revert: a revert commit would travel with the next sync and delete the downstream's own work. A repository admin:

1. Records every active ruleset whose `include` matches the target (`gh api repos/uzh-bf/klicker-uzh/rulesets`).
2. Disables each with `gh api -X PUT repos/uzh-bf/klicker-uzh/rulesets/<id> -f enforcement=disabled`.
3. Pushes `git push --force-with-lease=<target>:<bad SHA> origin <good SHA>:<target>`.
4. Re-enables each recorded ruleset and confirms with `gh api repos/uzh-bf/klicker-uzh/rules/branches/<target>` that the original rules apply again.

Afterwards, check that no remote branch or open PR contains the bad SHA (`git branch -r --contains <sha>`), ask anyone who fetched the target in that window to rebase, and close any `sync/` PR that followed the bad SHA together with its branch.

### Squashed sync guard

The integration branches allow squash for feature pull requests, and GitHub cannot forbid it only for syncs. A squashed sync keeps the content but drops the source commits from the target's ancestry, so every later sync re-conflicts on them.

`sync-ancestry-guard.yml` runs on every push to a sync target. When it finds an unrepaired squashed sync, it opens a restore pull request from `chore/restore-ancestry-pr-<n>` and fails the `sync-ancestry` status on the target. Merge that restore PR **with a merge commit**. It changes no files, although its file list repeats the squashed changes.

Until then the `sync-ancestry` check, required on all three sync targets, fails every non-sync pull request into the target. A pull request that passed before the squash stays mergeable until its next push.

### Changing the sync chain

The `PAIRS` constant in [draft-sync-prs.cjs](../.github/scripts/draft-sync-prs.cjs) is the authoritative list of automated source (`head`) and target (`base`) pairs. Branch names matching `v3-*` do not enroll themselves. Change the list only for an approved integration-chain change.

When adding, renaming, reordering, or retiring an integration branch, update the following in the same PR:

1. `PAIRS`: exactly the approved adjacent forward hops, without shortcuts or reverse pairs.
2. `on.workflow_run.branches` in [maintain-draft-sync-prs.yml](../.github/workflows/maintain-draft-sync-prs.yml): the distinct source branches. Check codebase must run on pushes to every source.
3. The `push` and `pull_request` branches of `sync-ancestry-guard.yml`: the distinct `base` branches. `sync-ancestry-guard.test.cjs` fails when they differ.
4. The pair and event expectations in [draft-sync-prs.test.cjs](../.github/scripts/draft-sync-prs.test.cjs), and the chain in `AGENTS.md` and on this page.
5. After the change reaches `v3`, a manual dry run whose reported pairs match the approved chain.

Removing a pair stops future maintenance but does not close its open PR. Branch deletion and the staging source are separate decisions.

## Required branch checks

PRs into `v3` and `v3-*` require `check`, `check-gitleaks`, `test-graphql-status`, `test-playwright-status`, `test-unit-status`, `test-olat-api-status`, `test-intl-production-status`, and `build-images-status`. The three sync targets additionally require `sync-ancestry`. A validated no-change selection may pass without running an irrelevant suite; missing, cancelled, failed or unexpectedly skipped evidence blocks.

`v3` allows squash merges only and requires linear history. The integration branches allow merge and squash. Administrators may bypass CI only through a pull request. A merge override does not qualify a staging candidate: promotion needs its own exact push validation and images.

Not required, and not to be described as enforced: Biome lint, Knip, AI reviews, CodeQL, and SonarCloud. A failing SonarCloud quality gate still fails its own workflow and blocks staging promotion.

## PR gates

### What runs when

| Situation                                                                        | Validation                                                                                                              |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Push to `v3` or `v3*`                                                            | Everything, including all eight Playwright shards and every staging image                                               |
| PR with application changes, draft or ready                                      | Suites selected by path filters, plus the full eight-shard Playwright run                                               |
| PR touching only Markdown and assets in `docs/`, `project/` or `.agents/skills/` | Class `documentation-and-planning`: formatting and contract checks. No Playwright, application build or static analysis |
| PR touching only `.github/workflows/` and `.github/scripts/`                     | Class `ci-orchestration`: a bounded Playwright selection and codebase check, plus static analysis                       |
| Draft PR                                                                         | Same as ready, except that staging image builds wait for `ready_for_review`                                             |
| Draft sync PR                                                                    | Image builds and Playwright wait for `ready_for_review`                                                                 |

`.github/scripts/minimum-validation-class.cjs` decides the class and fails closed: renames, deletions, mixed diffs, and a root `README.md` or `AGENTS.md` all expand to the full envelope. An unreadable decision widens validation and never blocks it.

### Contracts that are easy to break

- **No PR workflow subscribes to `edited`.** Every title or description edit used to restart validation and cancel the run in progress. After a base retarget, push or close and reopen the PR to revalidate. `ci-event-gates.test.cjs` enforces this, and also rejects an undocumented `ready_for_review` trigger or a required suite gated on draft state.
- **Do not add a shallow graft on a full clone.** `.github/actions/changed-paths` fetches the base ref shallowly only when the clone is already shallow; otherwise it truncates a stacked PR's history and breaks merge-base commands.
- **SonarCloud suppressions live in `sonar-project.properties`.** Biome moves a trailing `NOSONAR` comment onto its own line, where it silently stops working. Use a scoped `sonar.issue.ignore.multicriteria` entry.
- **Keep the i18n message files in `sonar.cpd.exclusions`.** The German and English catalogs have the same structure and would fail the duplication gate.
- **Fork and Dependabot PRs cannot receive `SONAR_TOKEN`**, so their analysis fails with a named unavailable result ([ADR 0043](adr/0043-sonar-analysis-credential-and-coverage-input-boundary.md)). At most one analysis is published per PR, head and base; re-run the workflow explicitly to analyze again.
- **Gitleaks is blocking.** A branch-creation push scans from the merge base with the default branch. Branches outside `v3*` are covered once a PR exists.
- **CI caches have one writer.** Codebase-check pushes write the hosted pnpm cache and the `v3` cache-seed matrix writes the Playwright caches. PR jobs only restore, so a dependency-changing PR may download packages on every run.
- **A PR's Playwright control plane comes from `v3`.** `public-pr-playwright-shards.yml@v3` is the envelope for every Playwright run; the candidate supplies source and tests only. Orchestration changes in a PR take effect after they merge to `v3`. Use the short `@v3` spelling in callers: the full `@refs/heads/v3` creates a run with zero jobs.
- **Closing a PR cancels its runs** through no-op jobs that join each concurrency group (`cancel-closed-pr-checks.yml`). A new per-PR workflow needs an entry there; the gate test fails without it.
- **PR titles must be valid conventional commits** (`.versionrc.js`), because squash merges use them.

### Reusing Playwright results

`.github/scripts/ci-verified-reuse.cjs` can accept an earlier complete eight-shard run of an identical tested tree. It is off unless the repository variable `CI_VERIFIED_REUSE_ENABLED` is exactly `true`, and unsetting it is the rollback. Hosted x64 and public ARM64 are distinct environments: ARM64 PR coverage never satisfies a hosted staging push. Any doubt about identity, age (seven days) or coverage reruns the suite.

### Playwright timings

`update-playwright-timings.yml` opens a human-reviewed PR that updates `playwright/timings.json` after a successful `v3` run. It needs `PLAYWRIGHT_TIMINGS_BOT_TOKEN`, because PRs opened with `GITHUB_TOKEN` start no checks. The table is tagged with its architecture, and a run from the other architecture leaves it untouched. Replacing the calibration is a deliberate human edit. See [Testing](testing.md#ci-matrix) for sharding and profiles.

### Cancelling obsolete runs

```bash
node .github/scripts/ci-obsolete-runs.cjs                             # list candidates
node .github/scripts/ci-obsolete-runs.cjs --apply --run-id <run-id>   # cancel one verified run
```

The tool cancels only runs it can prove are superseded, closed or duplicated, and never image publication, deployments or review status writers. `--force` retries a verified run that keeps an `always()` tail alive.

## AI review routing

| Reviewer                  | Request when                                                                                                                                                                                                      |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CommandCode draft review  | A coherent draft would benefit from feedback. A collaborator posts `/review-draft` (alias `/final-review`) on an eligible same-repository PR, draft or ready.                                                     |
| CommandCode stack review  | The layers work together. Post `/review-stack` (alias `/final-review-stack`) on the verified top PR for cumulative and cross-layer review.                                                                        |
| Greptile                  | The PR is stable, focused tests pass, and known edits are complete. Request one tier: `@greptileai review this at base` (1 credit), `plus` (3) for a consequential seam, or `apex` (10) for a named complex risk. |
| Hosted Claude Code Review | A consequential merge candidate after required checks pass and earlier findings are dispositioned. Request `@claude review`.                                                                                      |

Before a repeat, compare the held revision with the last reviewed range, batch fixes, and request a focused pass only for a material change or unresolved finding. The `final-ai-review` and `final-ai-stack-review` statuses identify CommandCode evidence. Neither records human approval nor grants merge authority.

Agents and the shared PR babysitter have standing approval to post the CommandCode commands on this public repository once exact-head CI and ordinary feedback settle. The approval covers the usage cost, but not non-public payloads or merging.

Findings are advisory. Verify each one against the code, then record it as fixed, follow-up or rejected. Put the problem, intended behavior and acceptance criteria first in the PR description: the review reads the title, up to 8,000 characters of the description, and changed `project/**/*-plan.md` files as untrusted context.

Claude PR Steward can push fixes for failing checks, conflicts and review feedback. Start it manually, one author-owned repair at a time, after the PR owner hands off that repair. Its scope is limited by the [steward skill](../.agents/skills/steward/SKILL.md).

Engine behavior, disposition markers, budgets, pausing and diagnostics are documented in [Shared OCR runtime](ocr-runtime.md).

### Repository contracts for reviewers

| Changed area                       | Guidance                                                                                                          | Focus                                                                 |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| GraphQL, permissions, operations   | [GraphQL API](graphql-api-layer.md), [API skill](../.agents/skills/klicker-graphql-api/SKILL.md)                  | Authenticate, authorize, execute; regenerate changed operations       |
| Prisma, migrations, data lifecycle | [Data and migrations](data-and-migrations.md), [data-model skill](../.agents/skills/klicker-data-model/SKILL.md)  | Minimal migrations, data preservation, guarded disposable databases   |
| Frontend, accessibility            | [Frontend conventions](frontend-conventions.md), [frontend skill](../.agents/skills/klicker-frontend-ui/SKILL.md) | Loading, error, keyboard and responsive states; real browser evidence |
| Tests and CI                       | [Testing](testing.md), [verification skill](../.agents/skills/klicker-testing-verification/SKILL.md)              | Exact-commit evidence, skipped work, partial coverage                 |
| Domain and cross-system changes    | [Domain model](domain-model.md), [architecture](architecture-overview.md), [ADRs](adr/)                           | Ownership, lifecycle and domain invariants                            |

`Participation.isActive` controls leaderboard opt-in only, never enrollment or access.

## Image builds

`v3_images-stg.yml` owns all 16 staging images, including the backend migrator and the two MCP servers. Its `plan` job selects targets from `.github/scripts/staging-image-targets.cjs`: a PR builds only images whose workspace dependency closure changed, a push builds all of them. `staging-image-plan.test.cjs` derives each closure from the workspace manifests, so adding a workspace dependency without widening the target fails the suite. Production images have one `v3_*-prd.yml` workflow each and build on `v*.*.*` tags.

- **SHA tags are published once.** Every push tags images with the full commit SHA. `stg-image-publish-guard.sh` skips the build when that tag exists, so a rerun can neither overwrite a promoted image nor move the branch tag backward.
- **PRs build without pushing.** Same-repository PRs share a BuildKit registry cache; push builds stay uncached.
- **Build context is the repo root** with `file: apps/<app>/Dockerfile`. Images install from `turbo prune --docker` output, so only the app and its workspace dependencies are present.
- **Vulnerability scans report, they do not gate.** Trivy covers the backend and migrator images and lists fixable HIGH/CRITICAL findings as warnings, but promotion requires a scan receipt that matches the promoted digest.

The five Next images (auth, chat, control, manage, PWA) ship `.next/standalone`. Auth and chat build with Turbopack; control, manage and PWA build with Webpack because `@ducanh2912/next-pwa` generates their service workers. Smoke-test the standalone server before publishing a framework upgrade.

**Every `NEXT_PUBLIC_*` value is baked in at build time and public.** GrowthBook browser settings come from repository variables with `_STG` and `_PRD` suffixes ([Feature Flags](./feature-flags.md)), and staging passes `NEXT_PUBLIC_ENV=staging` explicitly because the Dockerfiles default to `production`. An argument that never reaches the build fails without an error: without `NEXT_PUBLIC_ELEARNING_EMBED_ORIGINS`, for example, the chat silently ignores all eLearning page context. After changing build arguments, confirm the value in the served bundle.

### Dependency overrides

Every entry in the `overrides` block of `pnpm-workspace.yaml` must stay load-bearing: either some dependency range still resolves below the patched release, or the line is pinned for lockstep. A stale entry keeps rewriting importer specifiers, which `verifyDepsBeforeRun: error` then rejects in the Docker builders. Use the [dependency overrides skill](../.agents/skills/klicker-dependency-overrides/SKILL.md) to audit, add or drop entries.

## Release flow

Version bumps are **local and manual** via standard-version: `pnpm run release[:alpha|:beta|:rc]` bumps the root and the package manifests listed in `.versionrc.js`, writes the changelog, commits and tags. Pushing the tag triggers the production image builds. Strict `vX.Y.Z` tags also create a GitHub Release (`release.yml`); alpha tags do not. AI releases are tagged on `v3-ai` ([ADR 0051](./adr/0051-ai-releases-tag-v3-ai-with-deploy-parity.md)).

Production then rolls when the pinned tags in `deploy/env-uzh-prd/values.yaml` change on `v3`.

## Deploy parity across `v3` and `v3-ai`

ArgoCD `app-klicker` tracks `v3` for the chart and `deploy/env-uzh-prd/values.yaml`, while production images are tagged on `v3-ai`. A `deploy/` change that exists on only one branch therefore ships images that never met those manifests. This has kept the MCP servers out of production and reverted a fix that existed only on `v3`.

`.github/scripts/deploy-parity.cjs` runs on pushes to `v3` and on PRs into `v3`, and names every differing path under `deploy/`. A push must match. A PR that edits `deploy/` is blocked until both branches match; a PR that does not only gets a warning. To fix it, promote the `v3-ai` revision to `v3`, or backport the `v3` change to `v3-ai` first.

Image `tag:` and `pullPolicy:` lines in the environment values are excluded, because the branch that renders an environment owns its image references. The gate can go when `v3-ai` is retired ([ADR 0007](./adr/0007-reintegrate-v3-ai-behind-feature-flags.md)).

## Doc Query scope-token ownership on `v3-ai`

On `v3-ai` the ES256 signer for Doc Query lives in `packages/doc-query-client`, and `apps/chat/src/lib/server/docQueryScopeToken.ts` only re-exports it. `v3` still holds an app-local implementation in that file. A `v3` edit to it merges cleanly into `v3-ai` and silently restores the old signer.

`.github/scripts/doc-query-token-ownership.cjs` catches this on `v3-ai`. The fix is always the same: change `packages/doc-query-client/src/docQueryScopeToken.ts` and keep the chat module as the re-export.

## Deployment values

- **Staging** (`*.klicker.stg.df-app.ch`) follows the branch in the `STG_SOURCE_BRANCH` repository variable (`gh variable get STG_SOURCE_BRANCH`) through [staging promotion](#staging-promotion).
- **Production** (`*.klicker.uzh.ch`) uses pinned version tags and receives no `global.imageTag`.
- **Secrets are external.** Deployments reference `envFrom.secretRef` names, but the chart defines no `Secret` manifests. GrowthBook evaluators share `<fullname>-secret-growthbook`; the write-capable management key belongs only in `<fullname>-secret-growthbook-management` for the GraphQL backend.
- **Hatchet needs a matching pair.** `hatchet.client.apiUrl` renders `HATCHET_API_URL` and the external secret supplies `HATCHET_CLIENT_HOST_PORT`. Both must point to the same installation; healthy workers alone do not prove that schedule creation works.
- **Hatchet workers** have separate identities, slot budgets, health ports and a 90-second termination grace period ([Async & Workers](./async-and-workers.md#worker-runtime-contract)). Staging sets `minAvailable: 0` for the singleton workers so nodes can drain. The general worker has a higher memory limit because it runs course duplication.
- **Exam chat.** `chatAssessment` runs the regular `chat` image with `CHAT_ASSESSMENT_MODE=true` as separate resources. It loads `config-chat` first and a small overlay second. Rendering fails when the assessment origins are unset, because the chat would otherwise fall back to the regular hosts. The exam host's DNS and TLS are requested outside this repository.
- **Use `RollingUpdate` in production.** `Recreate` can leave a service with zero endpoints during slow image pulls, and PDBs do not protect against Deployment-driven scale-downs.
- **Topology spread is a tested contract.** `deploy/scripts/verify-topology-spread.mjs` renders the chart and pins which workloads spread across zones and hosts. It runs only in CI, because the dev container has no Helm.
- **KB graph values are coupled.** Set `hatchet.kbGraph.workflowName` and `backendGraphql.knowledgeGraph.host` together, or rendering fails. The worker secret must carry `KB_GRAPH_HATCHET_CLIENT_TOKEN` before `workflowName` is set, or the worker fails at startup.
- **KB ingestion on staging** is pinned by `pnpm run check:kb-ingestion-stg`. Whether an actor may start new work is a GrowthBook decision, not a values key ([Feature Flags](./feature-flags.md#knowledge-base-admission-controls)).
- `deploy/compose*` are v2-era self-hosting examples, and `deploy/scripts/rollout.sh` is a legacy manual restart.

### Replica ownership

Every rendered Deployment has exactly one replica owner. A static Deployment sets `spec.replicas` from its `replicaCount`. An autoscaled one omits `spec.replicas` and is targeted by exactly one HPA or KEDA scaler.

HPAs scale on CPU only, because retained Node.js heap keeps memory elevated after load subsides. An ArgoCD exception for replica drift must name the exact scaler target and `/spec/replicas`. ArgoCD `Healthy` does not mean `Synced`; check both. Run `pnpm run check:klicker-replica-ownership` after changing values or replica templates.

### PWA spot burst tier

With `frontendPWA.burst.enabled`, a `-frontend-pwa-burst` Deployment runs on `asyncspot` nodes and its HPA owns its replicas. The baseline keeps static replicas on regular nodes, and the Service selects both. Each tier has its own disruption budget.

The Klicker Applications use Argo CD's `RespectIgnoreDifferences=true` for the burst replicas. Argo then merges each object's live state into the desired manifest, so an in-place change to a list-valued field such as a label selector may never apply. The symptom is a resource that stays `OutOfSync` after a successful sync, and the remedy is to rename the resource.

Import `deploy/dashboards/klicker-pwa-burst.json` into Grafana to watch both tiers.

### PWA release asset Deployment

During a rollout, a page of one release can request `/_next/static` files that a Pod of the other release lacks. With `releaseAssets.enabled`, a separate `-frontend-pwa-assets` Deployment serves `/_next/static` and syncs one wave before the PWA.

The PWA image merges the static files of the `PREVIOUS_IMAGE` build argument into its own and keeps the five most recent earlier releases (`apps/frontend-pwa/scripts/merge-release-assets.mjs`). The PWA and assessment images keep separate chains. A rollback deploys an older asset set without the newer release's files, so roll forward instead.

## Deployment migrations

`prisma migrate deploy` runs as an ArgoCD **PreSync hook Job** (`templates/job-migrate.yaml`) before each staging and production rollout. A failed hook aborts the sync, so apps never start against an unmigrated database. The `backend-docker-migrator` image is built in lockstep with `backend-docker` and follows the same tag.

- The hook covers the primary GraphQL database. The assessment backend is covered only if its secret targets the same database.
- Use ArgoCD hook annotations only. A single one makes ArgoCD ignore every Helm-native hook in the chart.
- Rolling production back to a tag older than the migrator image requires `migrator.enabled: false`, or the hook blocks the sync.

See [Data & Migrations](./data-and-migrations.md#deployment-migrations) for recovery and [ADR 0001](./adr/0001-automate-db-migrations-via-argocd-presync-hook.md) for the rationale.

## Staging promotion

Staging ArgoCD tracks `refs/heads/stg-release` and passes its resolved commit to Helm as `global.imageTag`, which applies to every first-party image including the migrator. No values commit is involved. `.github/workflows/deploy-stg-promote.yml` moves that ref. It runs from the default branch, so a fix to the controller takes effect only once merged to `v3`.

The controller advances `stg-release` only when:

- the candidate is on `STG_SOURCE_BRANCH` and is a fast-forward of the current release;
- every required suite, all eight Playwright shards, the image builds and the SonarCloud gate succeeded in **push** runs for that exact SHA;
- every runtime image has a full-SHA tag with a stable digest, and scanned images have a matching receipt.

Missing evidence is retried and then deferred until the outstanding workflow completes. Failed or mismatched evidence stops the promotion. The decision and all digests are uploaded as a JSON receipt with a checksum.

Operating it:

- `STG_RELEASE_PROMOTION_ENABLED=true` turns on automatic promotion; unset it to pause.
- A manual dispatch is a dry run by default. A write needs `dry_run=false`, `confirm_ref_update=stg-release`, and the `expected_release_sha` and `expected_controller_sha` from the reviewed dry run.
- The push uses `STG_PROMOTE_TOKEN`, which needs contents and workflow write.
- After a sync, compare each container's `imageID` with the receipt. A successful sync, migration, workload health and user acceptance are separate checks.

[ADR 0003](./adr/0003-promote-stg-via-release-annotation-write-back.md) records the superseded annotation mechanism.
