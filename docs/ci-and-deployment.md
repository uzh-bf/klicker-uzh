---
type: Operations
title: CI & Deployment
description: PR gates, image builds, the standard-version release flow, Helm deployment reality, and what is NOT in this repo.
timestamp: '2026-10-17'
tags:
  - ci
  - deployment
---

# CI & Deployment

**The deploy driver is ArgoCD** (confirmed with maintainers; the ArgoCD `Application`/sync trigger itself lives outside this repo). What IS in-repo: the chart (`deploy/charts/klicker-uzh-v3/` — internally still named `klicker-uzh-v2`, chart version drifted behind the repo version), per-env values (`deploy/env-uzh-stg`, `deploy/env-uzh-prd`), Stakater **Reloader** annotations (`reloader.stakater.com/auto: "true"`) so config/secret changes restart pods, and an ArgoCD **PreSync migration hook** that runs `prisma migrate deploy` before each rollout — enabled on stg and prd (see [Deployment migrations](#deployment-migrations)).

## Automated review context and portability

Runtime changes and Klicker's caller-pin update normally share one PR. Commit
the runtime first, then pin its full SHA in a later caller commit. Ordinary CI
fetches that exact source commit and verifies that the final candidate ships the
same runtime manifest and assets. Read [the shared runtime guide](ocr-runtime.md#prepare-a-caller-upgrade)
for source, squash-merge and post-merge verification boundaries.

The [ocr-reviewer skill](../.agents/skills/ocr-reviewer/SKILL.md) is portable
across repositories and forges. Copy it unchanged when adopting this OCR
approach; keep repository-specific contracts and skill pointers in local docs.
It discovers relevant guidance through `read_review_context` and uses
`ask_review_advisor` under the adopting runner's configured bounds and quota.
An optional `lookup_library_docs` tool supplies bounded public dependency docs;
the adopting runner owns its public-library allowlist and separate quota.

An adopting runner must load the skill from trusted policy, fix the reviewed
revision and comparison range, expose the same authenticated MCP tool schemas,
and retain isolated credentials, bounded reads, usage receipts and sanitized
logs. Providers, reasoning, budgets, retries and publication remain runner policy.
GitHub PR and GitLab MR metadata map to that same review identity. GitLab
adoption additionally needs a trusted GitLab CI and MR-publication wrapper;
the workflow implemented and qualified in this repository uses GitHub Actions.

For KlickerUZH, discover contracts and specialized skills from these starting
points. They describe review evidence and grant no execution permissions.

| Changed area                         | Repository guidance                                                                                                                        | Review focus                                                            |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| GraphQL, permissions, operations     | [GraphQL API](graphql-api-layer.md), [API skill](../.agents/skills/klicker-graphql-api/SKILL.md)                                           | Authenticate, authorize, execute; regenerate changed operations         |
| Prisma, migrations, data lifecycle   | [Data and migrations](data-and-migrations.md), [data-model skill](../.agents/skills/klicker-data-model/SKILL.md)                           | Minimal migrations, data preservation and guarded disposable databases  |
| Frontend, interaction, accessibility | [Frontend skill](../.agents/skills/klicker-frontend-ui/SKILL.md), [interface guidelines](../.agents/skills/web-design-guidelines/SKILL.md) | Loading, error, keyboard and responsive states; actual browser evidence |
| Tests and CI                         | [Testing](testing.md), this guide, [verification skill](../.agents/skills/klicker-testing-verification/SKILL.md)                           | Exact-commit producer evidence, skipped work and partial coverage       |
| Domain and cross-system changes      | [Domain model](domain-model.md), [architecture](architecture-overview.md), [ADRs](adr/)                                                    | Ownership, lifecycle and domain invariants                              |

`Participation.isActive` controls leaderboard opt-in, independently of enrollment
and course access. Preserve GraphQL's authenticate → authorize → execute boundary.
Use the matching contracts for generated outputs, migrations, provider usage
and cached-token accounting.

## Draft sync PR maintenance

`maintain-draft-sync-prs.yml` maintains the exact forward pairs `v3` ->
`v3-ai`, `v3-ai` -> `v3-audit`, and `v3-ai` -> `v3-adaptive-learning`. Each
sync PR's head is a bot-owned branch,
`sync/<source>-into-<target>-<sha10>`, never the long-lived source branch. The
suffix is the source SHA the PR started from, so every new sync PR gets a fresh
branch. Branches that merely resemble this prefix without the hexadecimal SHA
suffix are outside controller ownership and are ignored. GitHub's
"Update branch" button and web conflict edits write to a PR's head. With the
source branch as head, one click merged `v3-audit` back into the production
branch `v3-ai`. With a sync branch as head, the same click only changes the
sync branch, and merging it moves changes in the intended direction.

On every run, for each pair, the controller:

1. Skips a pair whose open PR still has the source branch as head (`legacy`).
   Closing that PR lets the next run migrate the pair.
2. Advances an open sync PR's head to the current source tip. It fast-forwards
   an unchanged head. A head that maintainers changed, for example by resolving
   conflicts or using "Update branch", is never reset: the source is merged
   into it. A merge conflict is reported as `conflict`, and the controller
   keeps one comment on the PR naming the blocked source SHA until a later
   merge succeeds. The PR can stay mergeable into its target meanwhile, so
   check for that comment before merging.
3. Otherwise opens a draft when the source has commits and a non-empty diff
   absent from the target. It creates a fresh sync branch at the source tip.
   If a branch of that name already exists at another commit, the controller
   reports `stale-branch` and leaves it alone; delete it to let the next run
   proceed.

Draft/ready states are preserved. The controller replaces the complete description
on creation and reconciliation with a deterministic changelog: exact revision
links, imported commit subjects grouped by conventional commit category,
merge-edit paths and additional sync-branch commits. Category names and order come
from `.versionrc.js`; headers support optional scopes and `!`, case-insensitively.
Unrecognized or malformed subjects remain under Other. Empty sections and
zero-omission footers are omitted, and revision metadata follows the changelog.
It includes source commits only when the actual sync head contains them,
and excludes target history. Subjects and paths use code spans so embedded
mentions and issue references create no cross-reference notifications. There is
no model-generated explanation or manually maintained section; agents leave these
bodies to the controller and report in chat, existing checks or separately
authorized comments. Existing prose and screenshot sections are replaced on the
next maintenance run. Legacy source-headed and ancestry-restoration PRs retain
their separate behavior.

Merge edits come from Git's remerge diff against the recorded two-parent merge.
They include conflict resolutions and any other changes from Git's automatic
merge, without inferring intent. Separate sync-branch commits appear as additional
changes; octopus merges explicitly report unsupported analysis. Bodies have a
60,000-byte UTF-8 budget, with counted omissions and immutable comparison links.
The generator reserves metadata, then prioritizes merge edits, additional changes
and imported commits. A squashed sync can relist already-present changes until
its ancestry-restoration PR merges.

The controller reads head and target revisions directly from Git refs before
analysis and rechecks those refs before writing. PR revision metadata can lag a
branch update, so it is used for identity and lifecycle checks rather than the
analyzed SHAs. A moved ref, closed PR, changed repository or retargeted candidate
defers the body update. Branch advancement and preview labels also use the canonical head, so stale PR
list metadata cannot cause a redundant or rejected non-fast-forward update.
GitHub provides no atomic body-update lease; movement after that read is
reconciled on a later run. Analysis failures retain
an existing body and report failure without blocking branch advancement or the
conflict notice. A new PR requires successful analysis; other pairs continue.
Manual previews include generated bodies and write no branches, PRs or comments.

Ready sync PRs
keep tracking the source; review and merge decisions apply to the latest
synchronized head. The run summary and structured JSON logs list each pair's
branch action, description status and deferral reason. The controller
never force-updates a branch, never writes the source or target branches and
never merges. Maintainers
choose when to mark ready and merge with a merge commit to preserve ancestry.
Resolve conflicts directly on the sync branch.

The controller runs from `v3` after Check codebase completes for a push to any
configured source or target branch, or for a same-repository PR on a maintained
sync branch, regardless of the check result. Completion is a wakeup,
not a merge-readiness signal. All three pairs are reconciled against current refs on
every run; delayed or coalesced events do not replay old heads. The workflow
checks out its own trusted workflow SHA, including `.versionrc.js` for categories,
never the triggering branch or its artifacts. Invalid or missing category config
fails description analysis without publishing a placeholder.
History is fetched with the read-only job token into a shared isolated
bare repository, with blob filtering and lazy reads for merge analysis. Fetched
code is never checked out or executed. A controller source merge can cause one
additional check completion; unchanged reconciliation performs no writes. Target
wakeups can open the next draft immediately after a sync merge.
It becomes active when merged into `v3`, without waiting for the
workflow to reach the integration branches.

For manual reconciliation, dispatch from `v3`. Preview is the default:

```bash
gh workflow run maintain-draft-sync-prs.yml --ref v3 -f dry_run=true
gh workflow run maintain-draft-sync-prs.yml --ref v3 -f dry_run=false
```

Writes use the `SYNC_PR_BOT_TOKEN` repository secret: a fine-grained token
for this repository only, with Contents, Pull requests, and Workflows
read/write. Workflows write is needed because GitHub refuses ref updates that
bring `.github/workflows` changes without it. The separate token lets sync-PR
CI start without manual approval: `GITHUB_TOKEN` updates start no push
workflows, and the pull request workflows they trigger wait for approval. A
GitHub App installation token would remove the dependence on one person's
account. Without the secret, automatic and
non-preview runs fail and previews still work. The sync branches are not
protected integration branches, so the token needs no ruleset bypass. Drafts
skip staging image builds, Playwright and some analysis; the cheaper suites
still run on every draft head. Marking ready invokes the existing
ready-state validation; required checks must pass before merging.

Closing a sync PR without merging does not pause maintenance: the next eligible
run may create a new draft if changes remain. An API failure is reported rather
than treated as evidence that a PR exists; a duplicate-creation response is
accepted only after the matching open PR is found.

### Sync direction guard

`sync-ancestry-guard.yml` also rejects `v3-audit` and `v3-adaptive-learning`
history in `v3-ai`. Every pull request into `v3-ai` and every push to it fails
when the new head contains `v3-audit`'s oldest own first-parent commit, pinned
in `DOWNSTREAM_ROOTS`. `v3-adaptive-learning` was branched from `v3-audit`, so
the same commit is on its first-parent line too. Every later commit on either
branch descends from that root, so any merge of either into `v3-ai` carries it.
The check is a branch-health gate: once `v3-ai` contains the root, every later
pull request and push fails as well, until recovery removes it. A pin that is no
longer on each downstream branch's first-parent line fails the check instead of
passing it. Ordinary CI cannot see this: the
2026-10-12 back-merge of `v3-audit` into `v3-ai` passed every other check.

The guard covers only that edge. `v3-ai` history in `v3` is not checked,
because ADR 0007 plans to fold `v3-ai` back into `v3`. It also checks commit
ancestry only: a cherry-pick or rebased copy of downstream work is a new commit
and passes. Guard changes take effect per target as the sync chain delivers
them, because each push and pull request runs the copy of the guard on its own
branch.

Recovery from a back-merge that already landed is a force push of the target to
its last good SHA, not a revert. A revert commit would travel with the next sync
and delete the downstream's own work there. Several rulesets without bypass block it, so a repository
admin:

1. Records every active ruleset whose `include` matches the target, for
   example with `gh api repos/uzh-bf/klicker-uzh/rulesets`. For `v3-ai` these
   are `v3 integration branch protection`, `v3-ai direct integration
protection`, and `sync targets require pull requests`; for `v3-audit` the
   first and the last.
2. Sets each of them to `enforcement: disabled` with
   `gh api -X PUT repos/uzh-bf/klicker-uzh/rulesets/<id> -f enforcement=disabled`.
3. Pushes `git push --force-with-lease=<target>:<bad SHA> origin <good SHA>:<target>`.
4. Sets each recorded ruleset back to `enforcement: active`, then confirms with
   `gh api repos/uzh-bf/klicker-uzh/rules/branches/<target>` that the
   `deletion`, `non_fast_forward`, and `pull_request` rules apply again.

Afterwards, check that no remote branch or open PR contains the bad SHA
(`git branch -r --contains <sha>`) and ask anyone who fetched the target in that
window to rebase. If a `sync/` branch already followed the bad SHA, close its PR
and delete that branch. The next controller run opens a new draft on a fresh
branch from the recovered tip.

### Squashed sync guard

GitHub sets allowed merge methods per target branch, so the integration
branches allow squash for feature pull requests and cannot also forbid it for
syncs. A squashed sync keeps the content but drops the source commits from the
target's ancestry, so every later sync re-conflicts on them.
`sync-ancestry-guard.yml` runs on every push to a sync target (the `base`
branches of `PAIRS`). It walks the target's first-parent history back to the
most recent merge-commit sync. The first single-parent commit on that walk
whose pull request head brought source commits is an unrepaired squashed sync.
The guard then pushes `chore/restore-ancestry-pr-<n>` at that pull request's
original head, which GitHub keeps as `refs/pull/<n>/head` after branch
deletion. It opens a restore pull request for it, records a successful
`sync-ancestry` status on that head, and fails the status on the target.
Merging the restore pull request with a merge commit changes no files and
restores the ancestry. Its file list still repeats the squashed changes,
because GitHub diffs against the merge base.

The `sync-ancestry` pull-request check fails for every non-sync pull request
into a target with an unrepaired squashed sync. Any sync pull request, including
the restore pull request, passes with a warning to use a merge commit, because
merging it restores the ancestry. The block takes effect as a required check in
a dedicated ruleset scoped to `v3-ai` and `v3-audit` only; on
`v3-adaptive-learning` the guard reports without being required. The
`v3 integration baseline CI` ruleset also matches other `v3-*` branches, where
the guard never reports, so requiring it there would block every pull request
into those branches. It evaluates when a pull request's
head is pushed, so a pull request that already passed before the squash stays
mergeable until its next push.

### Changing the sync chain

The `PAIRS` constant in [draft-sync-prs.cjs](../.github/scripts/draft-sync-prs.cjs)
is the authoritative list of automated source (`head`) and target (`base`)
pairs. Branch names matching `v3-*` do not enroll themselves. Change this list
only for an explicitly approved integration-chain change; ordinary feature
branches and reverse release promotions remain outside automatic maintenance.

When adding, renaming, reordering, or retiring an integration branch, agents
must update the following together in the same PR:

1. Update `PAIRS` to contain exactly the approved adjacent forward hops, removing
   obsolete pairs without introducing shortcuts or reverse pairs.
2. Set `on.workflow_run.branches` in
   [maintain-draft-sync-prs.yml](../.github/workflows/maintain-draft-sync-prs.yml)
   to the distinct source branches in `PAIRS`. Verify that Check codebase still
   runs on pushes to every source; its name must match the workflow subscription
   and controller event guard.
3. Let `sync-ancestry-guard.yml` follow the targets: set its `push` and
   `pull_request` branches to the distinct `base` branches in `PAIRS`.
   `sync-ancestry-guard.test.cjs` fails when they differ.
4. Update the structured pair and event expectations in
   [draft-sync-prs.test.cjs](../.github/scripts/draft-sync-prs.test.cjs), retaining
   coverage that every new PR is a draft and unapproved sources are rejected.
   Update the chain in `AGENTS.md` and this page to match.
5. Run the focused controller tests and, after the controller change reaches
   `v3`, its manual dry run. Check the reported pairs against the approved chain
   before relying on automated creation.

Removing a pair stops future maintenance but does not close or retarget its
existing PR. Report any such PR for explicit disposition. Branch deletion,
merge authority, and staging-source configuration remain separate decisions.

## Required branch checks

The required baseline for PRs into `v3` and `v3-*` is `check`,
`check-gitleaks`, `test-graphql-status`, `test-playwright-status`,
`test-unit-status`, `test-olat-api-status`, `test-intl-production-status`, and
`build-images-status`. Selected suites must pass; a validated no-change
selection may succeed without an irrelevant suite. Missing, cancelled, failed,
or unexpectedly skipped evidence blocks the summary. Ready PRs require the
full eight-shard Playwright run unless the changed paths resolve to a bounded
change class, in which case the ready run carries that class’s bounded
envelope (see **Minimum validation envelope** under PR gates below); adding one
application file to the same diff restores the full envelope.

One `v3_images-stg.yml` workflow owns every staging image. Its `plan` job
resolves the changed-image selection at run time from the trusted inventory in
`.github/scripts/staging-image-targets.cjs` instead of through per-image path
filters, so a single run covers every affected image. Each target declares the
transitive workspace dependency closure of its image. Every Dockerfile runs
`turbo prune --scope=<workspace package> --docker`, so only those directories
can reach the build. A change to a package the image never bundles no longer
triggers it: `packages/transactional` and `packages/prisma-data` select only
chat, `packages/word-cloud` and the other frontend-only shared packages select
the six Next images, and `packages/export` selects none. Root manifests,
`turbo.json` and `.dockerignore` select every node target, and a push to
`v3`/`v3*` still builds all of them because the plan selects every available
target for a push. `staging-image-plan.test.cjs` derives each closure from the
workspace manifests, so adding a workspace dependency to an image without
widening its target fails the suite rather than silently skipping a needed
build.

Repository administrators may bypass CI on stable `v3` and on integration
branches only through a pull request; direct updates, force pushes, and deletion
remain protected on both. Stable `v3` still requires code-owner review,
resolved discussions, linear history, and strict up-to-date status checks, while
integration branches require none of those. A merge override does not qualify a
staging candidate:
promotion independently requires exact candidate push validation and images.
Older integration branches must receive the reporting workflows before they
can satisfy this baseline.

Biome and Knip advisory steps, AI reviews, CodeQL analysis, and the SonarCloud
analysis remain outside this deterministic required baseline. The SonarCloud
workflow waits for the quality gate, so a failing gate fails that workflow
instead of leaving a green run beside a red gate, and it fails closed with a
named reason when an event cannot receive the analysis credential. Neither
workflow is a required status check. Those checks must not be described as
enforced test results.

## PR gates

GraphQL and lightweight unit CI build their dependencies through scoped Turbo
`build` graphs with at most four tasks running concurrently. The GraphQL graph
includes the general worker and feature-flags package. Unit CI builds only
Prisma, types, grading, and util; it does not add Chat or PWA application builds.
Database setup and tests still run after successful dependency builds.
These jobs retain the hosted pnpm cache but do not restore the Playwright
Turbo snapshot: its `build:test` task identities and test-container environment
are not compatible with these hosted `build` tasks.

The shared `setup-node-pnpm` action preserves setup-node v4's exact lockfile key,
runner OS/architecture, and pnpm store path. Only successful codebase-check push
jobs write this cache; GraphQL, unit, and all PR jobs restore only. Every reader
still performs a frozen install. Dependency-changing PRs may download packages
on repeated runs until a matching push cache is available, and a failed check
push does not seed it. This reduces future duplicate PR entries without deleting
existing caches or changing storage allowances. A harmless setup-node post step
can remain on readers; verify the absence of cache upload attempts, not of post
steps. Playwright's separate trusted seed and cache contracts are unchanged.

Per-commit workflows: required `check` (one install covering format, syncpack,
lint, schema and guide drift, incremental builds and types, the rendered chart's
scheduling contract, plus advisory Knip) and required `check-gitleaks`. Branch
protection binds both contexts to GitHub
Actions and no longer requires the former split check jobs. The Node/pnpm
workflow uses pnpm 12.11.2, pins Node 24 via the root Volta configuration
(`package.json`), and uses the Turbo remote cache; `check-gitleaks` is a
standalone secret scan that installs the Gitleaks binary directly and needs
neither Node nor pnpm.

For a pull request whose changed paths resolve to a bounded class, the codebase
check keeps that class's contract suites and skips its application-wide steps;
see **Bounded codebase check** below. Pushes always run the full suite.

- **Path filtering**: A custom composite action `.github/actions/changed-paths` executes on PR events. Suites run path-scoped filters so that an unrelated change builds and tests nothing. No pull-request workflow subscribes to `edited`: a title or body edit never changes the tested tree, and GitHub cannot narrow that trigger to base retargets, so every description edit (including bot edits such as CodeRabbit's summary) used to start validation again and cancel the run in progress. A base retarget is revalidated by the restack push that normally follows it, or by closing and reopening the pull request. `ci-event-gates.test.cjs` enforces the rule. The action's metadata-only reuse branch (a suite skips only when its own required-status context already completed successfully for this head) stays as a defensive path for a workflow that still receives `edited`. The action fetches the base ref shallowly **only when the clone is already shallow**; on a full clone, adding a shallow graft can truncate a stacked PR's history and break later merge-base-dependent commands. The required `check` job is not path-scoped and runs for every subscribed event.
- **Single-job suites**: `test-unit`, `test-graphql`, `test-olat-api` and `test-intl-production` select, test and report inside the one job that carries the required context, and `check` runs its suite in the required job as well. Separate selector, suite and status jobs would each wait for a runner, and on a busy queue that wait is far longer than the work. The job always starts and gates its steps on the selection, because GitHub accepts a required job that was skipped. Service containers therefore also start when the selection is empty. The job must not use `always()`: GitHub keeps such a job running after a newer push cancels the run. The report step records schema version 2 evidence that names steps instead of jobs, and the staging promoter accepts it only when GitHub's own record shows that the terminal job, the selection step and every suite step succeeded, and that no separate suite or selector job exists. The promoter finds these steps by name, so rename one in the workflow and in `CI_SUITE_STEPS` together, on `v3` first. Version 1 evidence stays valid for source branches that still run separate jobs.
- **Playwright build handoff**: Each Playwright build job (hosted and public-PR) uploads the built GraphQL package, and each shard restores its generated client map into the source path used by the course-sharing specs. This keeps cached Turbo builds and uncached builds equivalent without regenerating the package eight times.
- **Minimum validation envelope**: One repository-owned classifier (`.github/scripts/minimum-validation-class.cjs`) turns the rename-aware changed-path records into exactly one change class and the decisions that class requires: `documentation-and-planning` for Markdown and assets under `docs/`, `project/`, and `.agents/skills/`, which runs no Playwright, no application build, and no static analysis; `ci-orchestration` for `.github/workflows/` and `.github/scripts/`, which runs a bounded Playwright selection, a bounded codebase check, and still the static analysis, because `.github/scripts` is analyzed source and a workflow file is analyzed input; and `application` for everything else. It fails closed: an empty, unresolvable, renamed, copied, or deleted diff, a path outside those trees, a mixed documentation-and-CI diff, and a root `README.md` or `AGENTS.md` all expand to the application envelope. The class travels with the run: the Playwright plan artifact and its `envelope_class` output carry it into the required status reporter, the codebase check uploads a classification receipt naming the paths that justified the class, and `.github/actions/change-envelope` is the one adapter every lane calls. Narrowing applies to pull requests only, so every push validates a deployment candidate in full whatever the class of its changed paths. A lane reads an empty or unreadable decision as the full envelope, and a classifier failure widens the lane with a warning instead of failing it, so a broken classification can neither remove validation nor block a required context. Class boundaries are reviewable source changes, and the reduced coverage a bounded class accepts is an explicit review contract rather than a silent path filter.
- **Bounded codebase check**: A pull request whose class is bounded still installs dependencies and still runs every contract suite that can falsify the class, including the CI queue and workflow contracts, the Playwright CI contracts, formatting, syncpack, and the documentation and policy drift checks; it deliberately skips the application-wide steps, which are the Turbo build, the TypeScript check, ESLint, Biome, Knip, and the Prisma schema-sync drift check. Pushes run all of them. The envelope is computed inside the suite job, on the checkout it already performs, so it never delays the suite behind a second runner allocation, and every skipped step is gated on its class output, so an unproven class runs it.
- **Playwright cache contract**: The pnpm store uses a stable dependency fingerprint containing Node/pnpm compatibility, the lockfile, workspace configuration, package manifests, `.npmrc`, `.pnpmfile.cjs`, and tracked patches. It does not create a duplicate store for each source commit or invalidate dependencies for a telemetry-only workflow edit. The separate `.turbo` fingerprint retains the conservative build configuration, synthetic environment schema, and immutable build-image contract, with source-specific snapshots. Both cache families include OS and architecture in their keys. The trusted `v3` cache-seed matrix builds on hosted ARM64 and x64 runners and is the only writer; public PR jobs remain restore-only readers. Restore stays disabled for PRs until a global or exact canary control enables it. Cache-service errors fall back to an ordinary install/build, while actual build failures remain failures. Compact build, shard, route, selector, and queue telemetry is retained for seven days; large build outputs and diagnostics keep their existing short retention. Seed telemetry artifacts include the architecture in their names. The hosted, checkout-free Playwright status job collects queue telemetry with only `actions: read` permission; telemetry errors do not alter the test result. Configuration and successful seeding are not performance proof: verify compatible matched keys, Turbo task hits, output equivalence, and a normalized comparison cohort before claiming a speedup.
- **Profile-aware Playwright runtime**: `playwright/profiles.json` assigns every active spec exactly once and the timing-aware sharder emits the canonical profile union for each shard. Exact `@devrouter/cli` `0.5.1` resolves that union and validates it against the repository-owned `playwright/runtime-contract.yml` without runtime access. When the trusted planner assigns a candidate-only spec to `full`, the adapter resolves that trusted union through the explicit `playwright` Devrouter profile, which covers every CI-supported application without selecting local-only MCP, LiteLLM, or MailHog resources. Activity-lifecycle specs that publish, schedule, start, or end activities select `live-quiz` because it owns both Hatchet workers. Both hosted and public-PR workflows fail closed when planning is unavailable or unexpected, then start only the selected app processes without exposing the host Docker socket. A caller checkout created before profile runtimes existed may use the explicit legacy full-stack startup only when all three profile-runtime files are absent; partial migrations fail closed. The job-level Postgres, Redis, and Hatchet containers remain fixed. The corrected manifest selects 57 app and worker process instances across eight shards instead of the previous fixed 72, a configuration-derived 20.8% reduction; this is not yet measured end-to-end speedup evidence.
- **Stacked pull requests**: The consolidated `check` workflow runs for every opened, synchronized, or reopened pull request target, including feature-branch targets used by stacked PRs. Its push trigger remains limited to `v3` and `v3*`.
- **Status reporting and cancellation**: The Playwright status job reports real failures and successful path skips. Draft and ready PRs run the same Playwright execution envelope. Every push and every ready PR must show successful execution in full mode with the complete eight-shard matrix; a draft may attest the narrower plan the trusted envelope selected for it, which is a partial shard set or a skip, while any other mode, a partial matrix on a full plan, unexpected skips, missing outputs, failures, and cancellations without proven supersession fail. Smart-draft selection stays off until the `PUBLIC_PR_PLAYWRIGHT_SMART_DRAFT_ENABLED` repository variable, or its exact-canary PR variable, enables it for an eligible same-repository draft; forks, bots, private repositories, and the force-hosted canary keep the full plan. PR closure cancels running execution through the same checkout-free no-op job; conversion to draft has no Playwright trigger, so it preserves the running plan without starting a replacement. Ready transitions still run the existing validation and reuse gates. They exclude workflow cancellation and canceled execution dependencies, so obsolete reporters do not keep waiting for a runner. Playwright retains one route-neutral concurrency group on its reusable-workflow caller; the called workflow has no concurrency and its sibling jobs cannot cancel each other. The status job stays outside this group. Queue telemetry and metadata uploads run in that same hosted reporter, including after test failures, and stop on cancellation.
- **Verified Playwright result reuse**: `.github/scripts/ci-verified-reuse.cjs` is the active policy. Reuse defaults off unless `CI_VERIFIED_REUSE_ENABLED` is exactly `true`; an unset/false value is also the rollback switch. It requires a successful latest attempt from the same repository, the canonical caller workflow byte-for-byte, the actual trusted reusable workflow revision recorded by GitHub, a v2 tested-source receipt bound to the PR number and target branch, and the exact complete eight-shard plan and executed coverage. Artifact API timestamps must place both receipt and plan creation inside the corresponding successful trusted upload step of that exact run attempt; a later deleted/recreated replacement cannot authorize reuse. The first candidate-executing build step must start in a strictly later timestamp second than the producer upload completes; same-second or missing timing evidence causes an explicit miss. This relies on the trusted workflow ordering and is not a general artifact-signature mechanism. Source attempts older than seven days, missing/expired/ambiguous artifacts, digest mismatches, partial plans, failed/cancelled attempts, inaccessible APIs and transitive reuse chains all rerun. Each lookup logs a miss reason and a source link when one was found. The old v1 helper remains for historical audit tests and shared collection/coverage primitives; workflows no longer use its acceptance path.
- **Control input closure**: Trusted checkouts materialize exactly `/.github/`, `/playwright/`, `/.devrouter.yml`, and `/.gitattributes` in non-cone sparse mode. The control fingerprint covers every file, symlink, mode and submodule in that boundary, including new transitive scripts, toolchain locks, workflow/action definitions and selector data. Builds and tests consume the candidate checkout separately, and its entire Git tree must match exactly. Thus deployment-values-only control changes do not invalidate a result, while a changed deployment file in the actual tested tree still does. Moving composite-action refs are replaced with local actions from a separate immutable checkout of `job.workflow_sha`; upstream actions, browser and service containers are pinned. Node is exact, pnpm is exact, and the CI profile planner installs its complete npm lock with integrity checks. Adding control dependencies outside the sparse boundary requires extending the boundary and its verifier/tests together.
- **Runner compatibility**: Hosted Linux x64 and public Linux ARM64 are distinct supported environments. Reuse requires the same route, provider, OS, architecture, worker count, pinned container/service/toolchain definitions and full plan. Host kernel and patch revisions within the same route are considered compatible because execution is in the pinned container; this is not an attestation of host integrity. **A hosted x64 draft run still reruns when readiness selects public ARM64. Public ARM64 PR coverage cannot satisfy a hosted staging push.** Paid qualification waves retain their actual-execution admission. No service image is published from a PR. The locked profile planner is exposed through a clean `bin/devrouter` path accepted by the production host-executable resolver; its dependency tree stays locked under `node_modules`.
- **Lifecycle and in-flight validation**: Readiness enters the same concurrency group with cancellation disabled, so an active draft execution finishes before the ready lookup runs. GitHub owns this queue; there is no polling runner or separate wait job. New commits and closure still cancel obsolete work. There is no custom queue deadline beyond GitHub concurrency and the existing job timeouts. Only completed, independently proven coverage may satisfy the current run, and the verifier rechecks the live PR/merge and source attempt before acceptance.
- **Squash and ordinary merge pushes**: For `v3` and `v3-*`, an opted-in caller may reuse its merged PR's actual full hosted result. GitHub's commit-to-PR association, exact merged commit, first-parent base, tested synthetic merge parents and identical trees prove identity; commit messages are ignored. Two-parent merges also bind their second parent. The push retains its own required status. The staging controller runs its own trusted verifier and independently reconstructs the complete source proof before admitting skipped push shards, recording the source in `validationReuse`. A green reporter, a candidate receipt, a generic cache hit, or ARM64 coverage alone cannot authorize promotion. All other promotion, image, scan, ancestry and selection gates remain in force.
- **Rollout and remaining suites**: Land producer, verifier and promotion consumer together, then obtain actual full v2 receipts under the trusted `v3` workflow. Before enabling the reuse variable, qualify a same-route draft/ready example, a squash example, and a staging-controller dry run with synthetic data; this PR does not change that variable or run a deployment. Set it false/unset to resume actual execution immediately; restoring the readiness trigger rolls back stage 1. Codebase push checks include Git history and still execute. Unit/GraphQL, OLAT and production-translation pushes also still execute: their current candidate-authored producers do not meet this trusted v2 provenance contract. This is an explicit remaining optimization, not completed reuse; the implementation plan inventories each missing identity and migration needed.

- **Draft → ready transition contract**: Marking a draft PR ready fires `ready_for_review` on the unchanged head SHA and re-runs every workflow that lists it. Draft and ready PRs now run the same validation, so a green draft-era run stays authoritative. The validation suites (`check`, `test-unit`, `test-olat-api`, `test-graphql`, `test-intl-production`) run identically for drafts and ready PRs; they do not list `ready_for_review` and do not gate any job on `github.event.pull_request.draft`. The consolidated staging image workflow (`v3_images-stg.yml`) is the documented exception: draft pull requests defer every build leg of the selected plan (each build job gates on `github.event_name != 'pull_request' || github.event.pull_request.draft == false`; pushes always build) to relieve the constrained hosted ARM64 pool, and the workflow lists `ready_for_review` so the boundary restores the deferred builds on the unchanged head. The same run owns the required `build-images-status` context, so the image-build contract recomputes against those restored builds. Its always-reporting terminal job passes a genuine success and fails a real failure, an unexpected skip, a cancellation, or missing selection data, whether or not the pull request is a draft. Draft sync PRs are the second exception: their Playwright envelope selects a `skip` plan with reason `draft-sync-deferred`, and the ready transition runs full validation. Otherwise `test-playwright` runs the full eight-shard suite for drafts and ready PRs alike unless the changed paths resolve to a bounded class, whose bounded Playwright selection applies in both states; at the `ready_for_review` boundary its envelope validates the draft-era full proof instead of rebuilding and retesting an unchanged head (see equivalent pull-request lifecycle validation above). Marking ready preserves CommandCode review evidence for the same revision. `ci-event-gates.test.cjs` fails any `ready_for_review` trigger without a documented lifecycle role, and fails any required suite that gates on the draft state, so the duplicate-run and draft-deferral classes cannot return silently.

- **Public PR ARM64 runners**: The exact reusable `public-pr-playwright-shards.yml` workflow is now the single backend-neutral Playwright envelope. A hosted preparation job checks out trusted `v3` control files separately from the candidate data, computes one route and one canonical selector plan, and both hosted and public execution jobs consume that same plan. The execution jobs call composite actions from a separate immutable trusted checkout; candidate code supplies source and tests but cannot replace the orchestration action. Drafts run the plan the trusted route selects: the full eight-shard suite by default, the change-based plan when smart drafts are enabled, and a deferred skip for draft sync PRs. Ready PRs and pushes run the full suite unless a bounded change class applies, and pushes never narrow. Forks, bots, private repositories, pushes, malformed event or policy data, and disabled smart routing fall back to hosted full execution; only `route_hint: auto` is accepted, and any other hint rejects the invocation. `PUBLIC_PR_ARM64_PLAYWRIGHT_FORCE_HOSTED_CANARY_PR` can force one exact PR to hosted execution without changing the global public rollout. The build artifact archives `packages/*/dist`, so every workspace package dist is covered without a hand-maintained list. Public jobs use read-only contents permission, receive no secrets, do not persist checkout credentials, and publish no service ports. They restore available pnpm and Turbo caches but never save caches from public PR jobs. The required `test-playwright-status` gate remains GitHub-hosted and consumes the one reusable invocation result. The public runner group stays restricted to `uzh-bf/klicker-uzh` and the exact workflow `uzh-bf/klicker-uzh/.github/workflows/public-pr-playwright-shards.yml@refs/heads/v3`; no other repository or workflow can target it. Two persistent public hosts expose eight runner processes, four per host. They have no private repository or private-network access and require scheduled rebuilds plus immediate replacement after anomalies. Disk cleanup is not compromise recovery.
- **Reusable workflow reference syntax**: The Playwright caller uses `uzh-bf/klicker-uzh/.github/workflows/public-pr-playwright-shards.yml@v3`; GitHub records that ref as `refs/heads/v3`. Keep the full `@refs/heads/v3` spelling for the organization runner-group policy; composite actions use the exact called workflow revision. Using the full spelling in the reusable-workflow caller creates a zero-job workflow run. The trusted cache seed also marks only its exact checked-out workspace as a Git safe directory before reading repository metadata inside its container.
- **Public ARM64 performance evidence**: The first eight-way run after rollout (`33246023106`, 2026-08-29) scheduled all eight shards simultaneously on distinct `public-pr-arm64-01` through `-08` runners. The restore-only build took 3m59s instead of the prior 7m43s cache-writing build. Shard jobs ranged from 14m30s to 21m24s; the remaining floor was spec structure, led by the 846-second serial live-quiz file. Job summaries report the prepare, build, and shard runner names, while the hosted status job records the selected route and dependency results. GitHub's own step timestamps remain the source for phase duration.
- **Closed PR execution**: Closing or merging a PR starts a checkout-free GitHub-hosted no-op in that PR's existing execution concurrency group. It cancels obsolete Playwright execution without an Actions write token. The close event does not start preparation, builds, shards, status reporting, or telemetry. Push verification uses a branch-ref key and remains independent. Cancellation is asynchronous; verify actual job termination before counting capacity as recovered. Reopening a PR resumes the normal execution path.
- **Closed PR check sweeping**: `cancel-closed-pr-checks.yml` fires only on `pull_request: closed` and joins every other per-PR workflow concurrency group through a no-op matrix leg with `cancel-in-progress`, so merged or closed pull requests also reclaim queued `check`, gitleaks, CodeQL, SonarCloud, OpenCodeReview, unit/GraphQL/OLAT/translation validation, dependency review, staging image builds, and build-fallback capacity without an Actions write token. Each matrix entry carries the target's literal group prefix — the workflow name, or `intl-production` for the translation suite whose group does not use `github.workflow`. Three entries cover the lecturer/student MCP workflows that exist only on the v3-ai and v3-audit integration branches; on v3 those legs finish as no-ops, and the gate test allowlists them as documented integration-only entries so the single v3-owned matrix stays valid across the sync chain. Playwright keeps its own dedicated cancel job, the final-review workflow owns its closed-event supersession, and push-only, `workflow_run`, dispatch, and reusable workflows have no per-PR groups. A target still waiting for its first runner can reject the joining leg with a 409 conflict; that state self-resolves, `fail-fast` is disabled, and sweeping is a large reduction rather than a guarantee. `ci-event-gates.test.cjs` fails when a per-PR workflow appears without a sweeper entry or a sweeper entry stops matching a live workflow, so renames cannot silently break coverage.
- **Playwright selector shadow**: The trusted envelope still builds the draft selector shadow plan on draft PRs, and because drafts now run the full canonical suite, that shadow observes the partial plan a draft could have used without narrowing execution. Ready transitions and subsequent ready updates run the same full eight-shard suite; integration-branch pushes retain their separate verification.
- **Organization ARM64 pool provisioning**: `util/provision-hetzner-arm64-runner.sh` provisions a fresh or explicitly reset ARM64 VM as either `public-pr-arm64-01` through `-08` or `trusted-arm64-01` through `-04`. A VM may host several isolated runner directories and services while sharing Docker and disk cleanup. `util/provision-public-pr-arm64-pool.sh` runs from an administrator host and provisions runners `01` through `04` on one fresh 16-vCPU, 32-GB VM and `05` through `08` on another. It verifies both remote platforms, pins and verifies the remote provisioner, keeps the short-lived GitHub token out of command arguments and files, proves `runner-admin` SSH before root login is disabled, and verifies every service. The matching runner groups must exist before provisioning and must use selected-repository access. The provisioner deliberately does not enforce GitHub's optional workflow allowlist, so the groups and runners can be created before their final reusable workflows exist. The public group may select only public repositories, while the trusted group may select only private repositories. Before enabling public rollout, restrict the public group to `uzh-bf/klicker-uzh` and the exact `uzh-bf/klicker-uzh/.github/workflows/public-pr-playwright-shards.yml@refs/heads/v3` workflow. Configure trusted repository and workflow restrictions after its workflow exists; neither policy change requires runner reprovisioning. Pool assignment is immutable after provisioning because a persistent runner may retain job data. Every apply downloads the pinned runner archive, verifies its checksum, and compares an existing installation against every packaged file before reuse. The short-lived registration token enters `config.sh` through its supported environment input rather than process arguments. `util/reset-hetzner-arm64-runner-host.sh` supports the one-time conversion of the five dedicated, local-disk hosts created by the earlier Klicker-specific provisioner. It removes runner credentials, work data, the runner account, Docker packages, and all local Docker data while preserving `runner-admin`, SSH hardening, SSH keys, UFW, and OS updates. It is not compromise recovery or secure disk erasure: never use it after untrusted execution or suspected compromise, and never prepare a public-PR host if it has received repository, organization, environment, or external secrets, private data, or private source. Those cases require VM replacement. Public PR services are reachable only inside each job's Docker network, and each Playwright shard uses a run-specific Hatchet volume. The provisioner enables UFW with deny-by-default inbound traffic and OpenSSH as the only inbound allowance. Threshold cleanup removes unused Docker volumes as well as old containers, images, and builder data. Use the VM's local NVMe storage initially and add a protected volume only after monitoring shows sustained disk pressure.
- **Prisma Schema Drift**: A custom `check:prisma-sync` smoke check compares schema structures in the monorepo against mirrored schemas in `apps/analytics` to enforce database integrity.
- **Markdown Linter**: `check:agents-md` validates links and command script correctness inside the codebase guide.
- **Format + lint**: `check` runs blocking Biome + Prettier formatting and the blocking Turbo/ESLint safety net. Biome lint remains advisory. The same job also runs `check:prisma-sync`, `check:agents-md`, and `check:removed-doc-artifacts`.
- **Unused code**: `check` runs Knip **advisory** (non-blocking); ratchet it to blocking only after the per-workspace entry config is tuned.
- **Secret scanning**: `check-gitleaks` runs a **blocking** Gitleaks scan of commits introduced by the push or pull request (`.gitleaks.toml`, default ruleset + false-positive allowlist). For a branch-creation push, where GitHub supplies an all-zero `before` SHA, it fetches the repository default branch and scans from its merge base to the new tip; it fails closed when the default branch or merge base cannot be resolved. The configured push trigger covers `v3` and `v3*`; other branch names are covered when a pull request is opened or updated. A local husky pre-commit hook scans staged changes when the binary is present.
- **SonarCloud suppressions must live in `sonar-project.properties`.** Sonar reports rules such as `typescript:S3776` on the function declaration line, and Biome always moves a trailing `NOSONAR` comment onto its own line, so an inline marker silently stops suppressing after formatting. Use a scoped `sonar.issue.ignore.multicriteria` entry instead (current example: the chat POST handler's cognitive complexity).
- **Server logging ownership**: root `check:all` includes `check:server-console`, which rejects active console calls in the explicit server-path allowlist. Application containers emit production NDJSON to stdout; the existing Alloy/Loki pipeline remains the transport boundary.
- **Security analysis**: `codeql-analysis.yml` analyzes JavaScript/TypeScript, the analytics Python sources, and the GitHub Actions workflows with SHA-pinned CodeQL v4 actions, and runs the `security-extended` suite as a pilot; the job is not a required check. A documentation-and-planning pull request skips the analysis in both workflows, because it changes no analyzed source: each workflow computes the class in a small classify job from the same changed-path records, and each analysis gate repeats the pull-request-only boundary, so a push, the weekly CodeQL run, and any class the classifier cannot prove still analyze. `v3_sonarcloud.yml` pins the Sonar scanner, derives the project version from the root `package.json`, awaits the quality gate on a pull request, and imports LCOV coverage only from a test run that belongs to the analyzed head and recorded the same tested source tree, rewriting the imported report paths to repository-relative form (`.github/scripts/sonar-coverage-inputs.cjs`, `.github/scripts/sonar-coverage-transport.cjs`); a missing or unverified report leaves coverage "not computed" in SonarCloud instead of reporting a satisfied metric, and no coverage threshold is armed yet. `.github/workflows/sonar-analysis.yml` holds the single analysis definition, and `v3_sonarcloud.yml` (branch push and ready-for-review boundary) and both coverage producers call it, so the analysis has one definition instead of one per host: the producer run that observes every producer terminal imports the coverage and analyzes, and a run that still sees a queued producer defers with a named reason instead of holding a runner, so no analysis job waits for a queued test run. At most one analysis is published per pull request, head, and base: a successful scan uploads a receipt artifact named for that revision, a later host that finds the receipt defers, and an explicit re-run (`github.run_attempt > 1`) ignores it and analyzes again. Fork and Dependabot pull requests cannot receive `SONAR_TOKEN`, so their analysis fails closed with a named unavailable result rather than an authorization error. **Analysis scope**: `sonar-project.properties` keeps application code, packages, deployment definitions, utilities and CI scripts in scope. Explicit test roots share those directories; test inclusions also act as source exclusions, keeping the indexed source and test sets disjoint. The three named Python test entry points are classified as tests. PostgreSQL owns `.sql`, `.pgsql` and `.psql`; PL/SQL retains `.tab` and `.pkb`, so Prisma migrations and initialization SQL are not analyzed as Oracle PL/SQL. A dialect change can change applicable rules and findings; it does not relax the shared quality gate. **New-code definition**: long-lived branches use the project definition, while short-lived branches compare against their merge target. The project pattern `(branch|release)-.*|v3(-.*)?` covers the maintained `v3` integration branches, which use the fourteen-day definition. The legacy `dev` analysis remains the project's main dashboard; use an explicit branch link when checking current development. `.github/scripts/sonar-new-code-boundary.cjs` reads the recorded branch type, merge target and measured scope rather than assuming that every `v3` branch is short-lived. It runs after the scan, including a failed pull-request gate, and stays non-fatal when an API or measures are unavailable. Branch analyses remain published without awaiting their quality gate; pull-request analyses await it against their actual base. Changing the main dashboard requires a separately approved, history-preserving migration; deleting branch analyses is not part of ordinary setup. Draft pull requests deliberately defer analysis. Their existing `ready_for_review` event analyzes the held revision after readiness is authorized. The scanner job executes no contributor build, test or dependency lifecycle script; see [ADR0043](adr/0043-sonar-analysis-credential-and-coverage-input-boundary.md). Missing external TypeScript configurations, Helm rendering warnings and incomplete coverage inputs remain explicit limitations rather than reasons for blanket exclusions or an unverified coverage threshold. `dependency-review.yml` reviews changed dependencies and fails on high severity. The prior pnpm 11.5 workspace had verified GitHub dependency-graph coverage: the `v3` SBOM records 4,487 npm packages with 10,757 dependency edges, and the 336 open alerts are attributed to the root `pnpm-lock.yaml` (250), workspace `package.json` files (83), and `apps/analytics/uv.lock` (3), with resolved npm versions matching the `pnpm-workspace.yaml` override targets. Those counts describe the earlier pnpm 11.5 snapshot; recheck graph coverage after the pnpm 12 rollout. PR-time blocking of a newly introduced vulnerable dependency, and triage of the existing backlog, remain unverified. Trivy scanning is piloted on the staging backend-docker image and migrator by the `scan-arm-backend-docker` and `scan-arm-backend-docker-migrator` legs of `v3_images-stg.yml`, and the trusted staging controller admits a candidate only when the receipt of each scanned image matches the digest it is about to promote. Fixable HIGH/CRITICAL findings are reported, not gating: the policy step lists each one that no active exception in `.github/image-scan-exceptions.json` accepts as a workflow warning (severity, advisory, package, installed and fixed version, path) and passes, so a newly published advisory cannot stop a deployment; the uploaded report stays the audit source. An unreadable report still fails closed. The pilot scope is still those two images, so the other staging images publish no receipt yet. Because the controller runs the workflow definition of its own revision, this admission applies to the controller once this source reaches the default branch.
- **Automation**: CodeQL (JavaScript/TypeScript, Python, and Actions; weekly + PR) and SonarCloud run alongside — note that `sonar-project.properties` puts `packages/i18n/messages/**` and `packages/adaptive-i18n/src/messages/**` in `sonar.cpd.exclusions`, because locale catalogs are parallel translations of one key structure and copy-paste detection reads that as duplication by construction, failing the new-code duplication gate on any string-heavy PR; the files stay in scope for every other rule, so do not remove the exclusion. Conventional commits per `.versionrc.js` (feat/enhance/fix/docs/refactor/…); PRs are squash-merged, so the PR title must be a valid conventional commit.

- **Playwright timing feedback**: `update-playwright-timings.yml` listens for a successful direct `v3` run of `test-playwright`, validates all eight compact JUnit artifacts, and opens or updates one human-reviewed timing PR on `automation/playwright-timings`. It requires `PLAYWRIGHT_TIMINGS_BOT_TOKEN` with repository contents and pull-request write permissions. The default `GITHUB_TOKEN` is deliberately insufficient because PRs it creates do not trigger their required checks; the timing workflow never auto-merges.

Shard durations differ by architecture, so `playwright/timings.json` names the architecture its weights were measured on. The timing workflow maps the run's recorded route to `x64` for hosted runs and `arm64` for the public pool, passes it to the updater as `--architecture`, and the updater leaves the table untouched when it is calibrated for a different architecture, reporting why instead of writing. An untagged table is adopted by the producing architecture on its first tagged write. Replacing a calibration with another architecture's measurements is therefore a human decision rather than an automatic side effect of a successful run.

### AI review routing

| Reviewer                  | Request when                                                                                                                                                                                                                     |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CommandCode draft review  | A coherent draft would benefit from feedback. A collaborator posts `/review-draft` on an eligible same-repository PR. It also works after marking ready.                                                                         |
| CommandCode stack review  | The layers work together. Post `/review-stack` on the verified top PR for cumulative code and cross-layer review.                                                                                                                |
| Greptile                  | The individual PR is stable, focused tests pass, and known edits are complete. Request one tier with `@greptileai review this at base` (1 credit), `plus` (3) for a consequential seam, or `apex` (10) for a named complex risk. |
| Hosted Claude Code Review | Request `@claude review` on a consequential merge candidate after required checks pass and earlier findings are dispositioned. Configure Claude Code Review for manual requests in the provider dashboard.                       |

Before a repeat, compare the held revision with the last reviewed range. Batch fixes and request a focused pass only for a material change or unresolved finding. A stack pass covers interactions between layers. Hosted PR reviews cover the individual PR diff. Existing `final-ai-review` and `final-ai-stack-review` status contexts continue to identify CommandCode evidence. Neither records human approval or Claude review.

Claude PR Steward can push fixes for failing checks, conflicts and review feedback. Use manual start and one author-owned repair at a time. An existing PR owner must explicitly hand off that repair. The repository [steward skill](../.agents/skills/steward/SKILL.md) limits its scope. Start policy and billing are provider settings evaluated before the skill loads. [PR Steward instructions](https://code.claude.com/docs/en/pr-steward-pull-requests)

- **Portable draft advisor and repository context**: The trusted draft runner bootstraps
  `.agents/skills/ocr-reviewer/SKILL.md` as merged review rules. Its
  `read_review_context` MCP tool reads bounded Markdown from the trusted policy
  revision under `docs/` and `.agents/skills/`; it never loads candidate policy.
  The reviewer may ask `ask_review_advisor` a focused question with up to three
  source ranges from the immutable PR head. One broker shares eight attempted
  consultations across planning and all four review workers. It consults
  `zai-org/GLM-5.3` through `moat-advisor` at max reasoning with a 16 KiB
  complete request bound,
  16,384-token output cap, 480-second deadline and no retries. Failures consume
  a slot; malformed, truncated or unsupported evidence is rejected. The advisor
  prompt asks for one direct answer in two to four short sentences with decisive
  line evidence, or an `uncertain` assessment naming the missing evidence. This
  is answer-format guidance within the existing schema and token limits; it
  does not guarantee that a max-reasoning response will avoid the completion cap.
  The advisor has no execution, browser, write or recursive tools. Its verdict
  is advisory; the manual final-review gate remains separate. Missing advisor
  access leaves
  ordinary source review available with an explicit unavailable status. Provider
  keys stay in trusted adapter instances; the OCR child receives only local
  capabilities and no publication token. Sanitized seven-day receipts report
  registration, actual consultations and provider usage. Advisor receipts and
  job summaries also retain local dispatch counts and up to eight attempt outcomes
  with fixed stages and sanitized reasons. A local dispatch is not evidence of a
  provider request. Deadline labels distinguish timer expiry from client
  cancellation while preserving existing client errors and counters. Older
  receipts report unknown outcome details. Advice validation reasons distinguish
  finish status, tool count/name, argument JSON, object shape, assessment, answer
  type/length, evidence array/count and source evidence. An output-limit finish
  returns `advisor_output_truncated` to the reviewer and retains `length` in
  the receipt. Other advice validation failures return `invalid_advice`.
  Receipts omit answers, source and private reasoning. Older generic
  `invalid_advice` receipts cannot identify which check failed. Tool discovery describes the complete
  16 KiB serialized request bound, including overhead, the 256 KiB source-file
  bound and each range's 120-line/8 KiB bound; prefer minimal sufficient ranges.
  Bracket paths such as Next.js dynamic routes retain the same immutable-source
  and traversal checks. Draft and advisor costs use separate provider rates; a
  combined estimate is unavailable when either expected usage receipt is incomplete. Advisor usage has its own quota and does
  not change OCR's existing token accounting. This adds MOAT provider usage
  to draft review; source configuration becomes active only after merge.
- **Trusted review configuration**: `.github/open-code-review/repository.json`
  is read from the frozen trusted policy commit. The `ocr-repository/v1` schema
  selects only the fixed `draft-v1` profile, context roots, exact root Markdown
  contracts, guide pointers and public-library IDs. Unknown fields, invalid
  paths and missing declared entry points fail before provider dispatch. The
  donor explicitly exposes `AGENTS.md`, `CONTEXT.md`, `docs/` and
  `.agents/skills/`; reads retain the existing blob, symlink, line and byte
  bounds. Candidate configuration never replaces policy. Missing configuration
  retains the two directory roots and disables docs lookup through an empty
  library list. The schema grants no activation or execution-setting authority.
  Pure background/result helpers are shared with the final controller, whose
  policy digest includes their source. Final admission and its individual/stack
  execution contracts stay in the existing GitHub controller.
  The [shared runtime](ocr-runtime.md) packages these contracts as a pinned
  composite action and release manifest. Klicker's inactive reference caller selects a release
  that includes the `cmd-api-key` input; CI checks the caller against that
  published controller and verifies its trusted configuration and portable skill.
  Adopters qualify actual action execution in their own workflows.
- **Public library documentation**: `lookup_library_docs` uses Context7's
  [Search API](https://context7.com/docs/search-api) through the same trusted
  broker. `CONTEXT7_API_KEY` stays in the parent; OCR receives only its existing
  loopback capability. The trusted runner currently permits the public Next.js,
  React, Prisma and TypeScript documentation IDs through that explicit trusted
  configuration. Adopters select their own public-library IDs instead of
  inheriting this stack. Four attempted uncached
  lookups are shared across the run, independently of the eight advisor attempts.
  Each lookup has a 15-second deadline, no retry, a bounded upstream body and an
  8 KiB returned JSON envelope. Completed results are cached by library, query,
  version and language; concurrent misses may consume separate attempts.
  Missing credentials, rate limits and lookup failures leave source review and
  advisor consultations available. Returned snippets are evidence, not policy.
  The tool reports requested and served versions separately and marks missing
  or inconsistent provider version evidence unverified. The reviewer reads the
  dependency version from the reviewed source before supplying a hint.
  Queries are restricted to public API topics, with bounded input validation;
  obvious code, URLs and credential-like content are rejected. These checks
  cannot establish semantic privacy for arbitrary prose. Context7
  [stores formulated queries and uses LLM providers for reranking](https://context7.com/docs/security/data-privacy).
  Private repository adopters must authorize an appropriate public-query policy.
  No source excerpts or PR/MR descriptions are automatically attached. The
  existing sanitized tools receipt and `OCR docs` log lines report counters
  without query or result content. Failed lookups also record a fixed failure
  classification and the HTTP status of the most recent failed attempt, when
  a response arrived. Transport failures and deadlines remain distinct from
  HTTP rejection; older receipts without those fields report unknown details.
  Filtered live progress includes documentation tool start, completion and
  failure events without arguments or results. A separate service reference
  estimate uses
  the [2026-10-18 Pro overage rate](https://context7.com/plans) of USD 0.005 per
  upstream request; four requests represent USD 0.02. It excludes subscriptions,
  included allowances and model tokens, and is not an actual bill. Failed or
  disconnected requests retain unknown usage. The `draft_and_advisor` model
  cost and cache-savings formula remains scoped to those two models. Docs consume
  ordinary model context within the existing OCR ceilings. GitLab adopters can
  reuse the broker and skill with their own trusted CI and publisher.
- **Individual CommandCode review**: A collaborator with calculated `write` or `admin` permission posts `/review-draft` (alias `/final-review`) on an unstacked PR or on one verified native stack layer. The workflow uses `z-ai/glm-5.3-flash` through `moat-flash` with max reasoning, applies the repository's diff-led operational lenses, and publishes one consolidated review attached to an immutable head. Before review fan-out, one fixed public-safe request must return the expected function call; failure stops the run with bounded provider diagnostics. The manual jobs pin OpenCodeReview 1.13.0 and use its low review-effort preset for one review round; this does not lower the model's max reasoning setting. Both manual command paths use OCR's 200,000-token prompt ceiling, with estimated compression thresholds at 120,000 and 160,000 tokens. The separate completion cap remains 16,384 tokens. Before paid execution, one offline preview runs at the same prompt limit; malformed selection data or any `too_large` size exclusion stops the review. Other intentional rule and path exclusions remain valid: `final-review-rules.json` excludes unit tests and their support code (`*.test.*`, `__tests__`, `__mocks__`, `test/` directories and `tests/` directories under `apps/` and `packages/`) and documentation, in addition to OCR's default filters. Its `include` entry `playwright/**/*.ts` bypasses OCR's built-in test filter, so Playwright specs, helpers and configuration are reviewed. User excludes take precedence over `include`, so no exclude pattern may match `playwright/`. A successful selection preview does not prove that rendered group prompts fit or that the review completed. An individual file group gets up to 45 minutes, and an individual range has a 10,000,000-token aggregate ceiling on billable tokens (uncached input plus output; see the cache accounting below). When the first attempt returns structurally valid partial coverage for a non-budget failure, the same job may resume that exact session once with only the unused token allowance. Strict lineage and identity checks protect checkpoint reuse, and combined usage cannot exceed the original range ceiling. Budget exhaustion, an invalid session, or a still-partial resume fails immediately. The job has a 90-minute ceiling and reserves time after OCR for cleanup and finalization. No incomplete result reaches publication. The result CLI commands also emit a bounded JSON diagnostic to stderr
  with status, coverage counts, allowlisted failure classifications, resume outcome
  and a fixed rejection code. A still-partial resume has a terminal-status rejection
  rather than an identity error. The two-line resume-plan and JSON merge stdout
  protocols, coverage requirements and retry decisions remain unchanged. The mode-0600 OCR config contains an environment-based loopback token command, never the upstream key. Each OCR attempt starts its own adapter and removes `CMD_API_KEY` from OCR's child environment. The wrapper closes the listener before returning, and always-run configuration cleanup must succeed before publication. Keep these jobs on fresh GitHub-hosted runners. If no actionable findings exist, it records an evidence-bound clean success status with description `z-ai/glm-5.3-flash final review clean; evidence=<64-hex evidence digest>` and skips the PR comment. The evidence digest covers the exact PR range, review mode, root review, stack identity, dispositions, and policy. A later descendant containing only bounded, declared repairs may be attested incrementally; material scope changes, stale stack identities, missing dispositions, or exceeded bounds require another complete manual review. For a finding-bearing report, a permitted collaborator records the exact machine-readable marker `<!-- final-ai-disposition/v1 {"schema_version":"final-ai-disposition/v1","review_id":"...","root_head":"...","workflow_run_id":123,"entries":[{"finding_id":"...","state":"fixed|follow-up|rejected","reference":"public-safe reference","paths":["path/to/finding"]}]} -->`; every entry must cover exactly one root finding and include its finding path in the explicit remediation paths. Malformed or missing records force a complete review. Findings are advisory: collaborators verify them and record each blocker as fixed, follow-up, or rejected.
- **Individual requirements context**: `/review-draft` sends the normalized PR title and up to 8,000 Unicode code points of the description as untrusted context. Put the problem, intended behavior, boundaries and acceptance criteria first. Hidden HTML comments and image embeds are omitted before truncation; fenced and inline code examples remain data. The structured context marks descriptions as complete, truncated or absent; missing descriptions retain a title-only fallback. Links and images are never fetched. Description text cannot override trusted review rules, waive findings, change settings or grant authority. The effective background digest binds authorization, startup, evidence reuse, publication and finalization; an effective context edit during the run prevents stale success. The individual review also appends the pull request's changed `project/**/*-plan.md` documents, read from the head commit, as untrusted context: hidden comments and images are removed, and all plans share 16,000 code points in path order, so the earliest-dated plan comes first. At most ten plan files are read, a plan larger than 256 KiB is omitted, and only the first 65,536 code points of a plan are normalized, which bounds the cost of crafted content. The plans are context, not reviewed files; the background digest still covers only the title and description, because plan content is fixed by the bound head commit. Cumulative `/review-stack` retains its existing background and per-layer topology descriptions.
- **Manual stack review**: For a verified native stack, post `/review-stack` (alias `/final-review-stack`) on the top PR. The workflow uses `z-ai/glm-5.3-flash` through `moat-flash` for both the code pass and stack topology at max reasoning. Topology may consult the bounded full GLM advisor. It assigns cross-layer findings to exact layer deltas and publishes one report on the top PR. A stack file group gets up to 30 minutes. A full-stack range has a 20,000,000-token ceiling; each incremental layer range retains its own 750,000-token ceiling. The first eligible partial range in declared order may consume the job's single resume allowance and shares that range's ceiling. A later or ineligible partial fails immediately. The 90-minute job uses an inner code-review deadline to reserve time for cleanup, topology review, publication, and finalization. Partial coverage is never published. The topology request removes derivation-only patch operations before sending evidence and fails closed above its bounded request and output budgets. It receives bounded excerpts of prior code findings, reports only defects that depend on a cross-layer interaction, and suppresses a topology result when it restates an overlapping code finding with the same path and category. Metadata retains both generated and published topology counts for later evaluation. If neither pass produces an actionable finding, it records an evidence-bound clean success status with description `z-ai/glm-5.3-flash stack review clean; evidence=<64-hex evidence digest>` and skips the PR comment. It stores the immutable reviewed-path and rename-alias set in the trusted `Final AI stack clean evidence` check output so an unrelated default-branch advance can be revalidated without recreating a comment. The stack evidence digest covers the ordered layer identities, topology identity, exact range, dispositions, and policy. A later repair in one or more layers may use the same bounded, disposition-backed attestation contract when every changed layer descends from its reviewed head, every upper layer contains the current parent head, and each per-layer remediation range remains within the declared bounds. Topology drift, material scope changes, or missing dispositions require another cumulative review. Any layer drift resets the top `final-ai-stack-review` status, even when the top PR's SHA is unchanged. Neither final status grants merge authority; merge readiness still requires current evidence, green required CI, and terminal dispositions. The repository grants agents and the shared PR babysitter standing approval to post `/final-review` or `/final-review-stack` after exact-head CI and ordinary feedback settle; no per-run approval is required for the configured external MOAT request and its usage cost. This standing approval does not cover non-public payloads or grant merge authority. The babysitter still stops after two autonomous head-changing rounds and never guesses a tracker destination. Add `final-ai-review` or `final-ai-stack-review` to branch protection only after a controlled live run has proved its status lifecycle.
- **Stack topology evidence**: The topology pass receives unified Git diffs for
  every frozen layer, including unchanged lower layers during incremental repair.
  The root diff starts at the verified merge base; upper diffs use their recorded
  parent heads. The review job verifies commit/tree identities and reads local
  objects after the existing immutable-range fetches, with external diff and text
  conversion disabled. Missing objects, identity mismatches, binary changes,
  bounded Git-read failures and requests above the existing 1 MB ceiling stop
  topology dispatch. Source is neither truncated nor written into snapshot
  artifacts. Metadata-only changes remain valid evidence. Complete topology
  coverage means considering all supplied diffs; it does not establish inspection
  of unchanged source or executed tests. Findings use the same confidence,
  autofix and motivating-line contract as the code pass, plus exact layer and
  incremental-range attribution. Models, reasoning, budgets, usage accounting,
  retries and publication gates remain unchanged.
- **Clean-check URLs**: GitHub Actions ignores a custom `details_url` on checks
  created with `GITHUB_TOKEN` and returns the check's own repository URL instead
  ([GitHub explanation](https://github.com/orgs/community/discussions/26757)).
  Individual and stack evidence verification accepts the exact workflow URL or
  the exact repository `/runs/<check.id>` URL with a positive safe integer check
  ID. The external ID, status target and evidence metadata still identify the
  workflow run; the check ID is a separate identity. App, head, workflow success,
  policy, context, digest and reviewed-path validation remain required. A green
  workflow can otherwise appear stale when its returned URL is compared only
  with the requested workflow URL.
- **Publisher rejection diagnostics**: A failed validation or publisher step keeps its exact rejected JSON input as a one-day workflow artifact. The individual job retains its initial, resumed, or final result JSON as applicable. An allowed resume that remains partial is reported as an incomplete review instead of an identity mismatch. The stack job normally retains the combined code result and optional topology result. An incremental validation or resume failure may instead retain the exact affected range result JSONs, while a combine failure retains every range result passed to the failed combine step. The workflow never adds stderr, MOAT configuration, stack manifests, review-range directories as directories, unrelated wildcard inputs, or runner workspaces to these artifacts. Treat the payloads as public because this repository is public: use them only for offline parser diagnosis, never as authorization to replay or publish a review. The upload runs only after the corresponding validation or publisher step fails and does not change the failed job or final status. Live artifact proof remains a post-merge check because `pull_request_target` uses workflow code from the default branch. See [OpenCodeReview publisher rejection payloads](./solutions/integration/opencodereview-publisher-rejection-payloads.md) for the failure pattern and safe diagnostic boundary.
- **Final-review compression engine**: The manual individual and stack jobs build OCR 1.13.0 from immutable upstream commit `1672852136fc87748249d22bce0819f33419ea79` using Go 1.26.9, a verified source archive and the repository's compression patch. Installation runs the affected upstream race tests and fails closed; it never falls back to an unpatched executable. The installer and patch participate in review policy identity, and every attempt checks the executable's source/patch version marker. The compressor preserves the original review instructions, reserves their context cost, keeps one rolling summary in compressible history and includes evicted tool calls and results in the next summary. Group dispatch reserves rendered rules and maximum plan output before splitting oversized groups without excluding any selected path; oversized singletons still fail. Prompt, completion and aggregate ceilings, model, reasoning effort and complete-coverage validation remain unchanged. Synthetic request/token improvements establish an execution regression fix; complete live review remains a separate activation check.
- **Compression telemetry**: Patched manual binaries emit fixed lifecycle records with estimated context tokens before and after each compression computation. The adapter exposes sanitized progress events and bounded aggregate counts in the existing execution artifact and job summary. `rebuilt` means a usable snapshot was produced; a background snapshot can later be discarded, so these estimates are neither applied-context reductions nor billable usage or USD savings. Failed, cancelled and unchanged computations retain distinct counts. A version marker and fully drained, balanced records establish complete telemetry, including zero attempts. Missing instrumentation, malformed records, overflow or an incomplete stderr drain reports telemetry as unavailable while preserving cost accounting and the review outcome. Released draft binaries remain uninstrumented.
- **Legacy generated staging promotion**: Phase 1 supersedes the annotation-write-back mechanism and removes its `Verified generated staging promotion` no-report exemption. The successor creates no pull request, and a legacy-named promotion pull request follows ordinary final-review policy. Its privileged `workflow_run` executes only trusted default-branch control code; candidate Git objects and API metadata are inputs, never executable policy.
- **Offline qualification**: Public-safe synthetic receipts and a dependency-free evaluator live under `.github/open-code-review/qualification/`. The evaluator's strict synthetic contract covers explicit blocker and false-blocker dispositions, prompt-injection text treated as untrusted data, valid and invalid stack topology, exact path ownership, incomplete coverage, and token-counter consistency. It is intentionally separate from the runtime OCR parser and does not claim to validate live provider receipts. Run `node --test .github/open-code-review/qualification/final-review-qualification.test.js` and `node .github/open-code-review/qualification/final-review-qualification.js`; this checks deterministic local contracts and reports offline-only metrics. OCR 1.13.0 synthetic qualification exercises the released binary against the same adapter without a live key. Source tests cover token translation, native thinking-history restoration, bounded requests and cache, capability authentication, child isolation, and shutdown. The adapter digest participates in final-review policy identity, so earlier route evidence cannot silently qualify the new route. Neither offline path qualifies live model behavior, proves first-trigger success, or makes a merge-readiness decision. Real `/final-review` and `/final-review-stack` proof remains a post-merge gate because `pull_request_target` executes trusted default-branch workflow code.

Manual workflows run `final-ai-review.test.js` and
`final-ai-stack-review.test.js` without installing dependencies. Keep those
trusted helper suites dependency-free. YAML-based workflow assertions belong in
`ocr-self-update-guard.test.cjs`, which runs after dependency installation in
the codebase check.

The draft workflow selects `OCR_ADAPTER_PROVIDER=moat-flash` for both startup
and the separate summary process. Draft and manual main reviews use MOAT at
`https://api.commandcode.ai/inference/v1/chat/completions` with model
`z-ai/glm-5.3-flash` and `reasoning_effort` fixed to `max`. Manual final review,
stack code review, topology and the tool preflight use `moat-flash` with maximum reasoning.
Focused advisor questions select `moat-advisor` with
`zai-org/GLM-5.3` at maximum reasoning. The workflow supplies `CMD_API_KEY` to
the action through the `cmd-api-key` input, and the composite places it in the
review step only.
The advisor receives one question and up to three source ranges, each at most
120 lines and 8 KiB; the complete request is at most 16 KiB. Eight attempted
consultations are shared across the job's workers, ranges, resume and topology.
Its separate allowance is initialized once and cannot reset on a missing or
corrupt continuation state. The portable reviewer skill directs difficult and
architectural questions to the advisor after source inspection. The main
reviewer validates the advice and owns all coverage and final findings. See
[the runtime guide](ocr-runtime.md). Unknown profiles and missing selected
credentials fail closed without a provider switch.
The adapter converts OCR's `max_completion_tokens` to `max_tokens` and exposes
only final text plus separate reasoning metadata. Native reasoning metadata stays
intact in bounded process memory; OCR-facing reasoning prefers its nonempty
`reasoning` string, then text/summary details, then legacy `reasoning_content`,
avoiding duplicate reasoning. Complete native turns are restored on conversation
replay; missing or ambiguous history fails closed. OCR compression rewrites the
conversation prefix; a retained turn may then match one native payload by exact
assistant identity and reasoning hash. When the SDK omits reasoning, an exact
tool turn may instead match within its validated conversation key; cross-task
and ambiguous matches remain rejected. Main-review requests offering
`task_done` force tool use with `tool_choice: required`; a length-limited
response without a tool call may enter OCR's existing continuation loop once per
replayed chain, retaining its native history and billable usage. In draft reviews,
one additional empty length-limited response per main task can continue when
OCR returns a matching result from the latest tool-call turn since the first
truncation. Consecutive truncations fail, and compression cannot renew the
allowance. Only an actual completion tool call can finish the pass. For manual
MOAT final code reviews, the first tool-free main response may also finish with
`stop`. OCR asks for a real tool call on the next iteration under the same
limits. Empty text and prose carry no verdict. Another tool-free `stop` in that
scope fails closed even if compression has removed the earlier turn.
Auxiliary grouping, planning, filtering and compression requests remain
unchanged. Manual jobs retain seven-day aggregate execution counters for request
counts, input/output usage, missing tools, length finishes and history
restoration. These receipts contain no prompts, code, reasoning traces,
credentials or raw provider errors. The trusted draft runner starts its adapters
and broker in the parent process,

Manual jobs pass the private configuration to the adapter's
`run --ocr-config <path> -- <command>` option. Each attempt atomically fills in
its own loopback endpoint before starting OCR and restores the original bytes
with mode 0600 after cleanup, including failed or signaled children. OCR 1.13.0
ignores an incomplete saved endpoint rather than merging its extra fields into
environment settings, so the per-attempt URL is required for cache affinity.
The child keeps its original home/session directory and receives only the
loopback token; the upstream key stays in the adapter. A configuration update
or restoration failure stops the attempt before publication or another resume.

All three OCR modes configure `prompt_cache_key: "{ocr_session_key}"`. OCR expands
that template per conversation; the adapter validates and forwards the bounded
key. Direct tool canaries omit it. Provider cache hits remain opportunistic.
Cache reads are discounted, so the adapter reports billable usage
to OCR: a valid `usage.prompt_tokens_details.cached_tokens` is subtracted from
`prompt_tokens` and `total_tokens`, and the cache detail is dropped. OCR's token
budgets, summaries, resume allowances and the draft summary therefore count
uncached input plus output in every mode. A missing or invalid cache report, or a
response without a completion count, passes through unchanged with the full
prompt count. The adapter's own diagnostics keep the raw provider usage
and distinguish reported zero, missing and invalid cache usage.
`cached_prompt_tokens` and `uncached_prompt_tokens` cover only responses with a
valid cache report; consult `cache_usage_responses`, `missing_cache_usage` and
`invalid_cache_usage` before interpreting them. Cache keys and raw provider metadata
are never copied into those diagnostics. New receipts include only the
fixed profile and model identifiers so cost reporting can reject mismatched
receipts. MOAT profile cache hits remain opportunistic.

Draft reviews use the same bounded, sanitized PR-description context as manual
reviews, with the existing absent-description fallback. The description remains
untrusted data and cannot change review scope or policy.

Draft and manual adapters retain one diagnostics snapshot per adapter lifetime.
`request_types` splits counters into main review and auxiliary requests;
`conversations` contains at most 256 buckets keyed by an opaque process-local
digest. These IDs are not routing keys or file identities and cannot be compared
across adapter lifetimes. `unattributed_requests` counts requests without affinity;
`omitted_conversation_requests` counts requests beyond the bucket cap. Both remain
in aggregate and request-type usage. `request_duration_ms` sums request durations,
which overlap during concurrency; it is not review wall time or billed cost.
Timing diagnostics separately report the maximum forwarded-request duration and
the maximum duration of a completed response accepted by the adapter. The
accepted-response count exceeding 300,000 ms provides direct evidence of a
response beyond five minutes. Rejected completions, malformed responses,
cancellations and timeouts do not establish that evidence. A response may have
recorded usage before a later acceptance check rejects it, so usage-response and
accepted-response counts measure different events. Missing timing fields in
older receipts and unfinished shutdown accounting are reported as unavailable.
The `failures` counters use fixed categories for local/history rejection,
upstream throttling/rejection/server failure, timeout, transport, malformed
response, adapter failure, missing tools (including length/no-tool), truncated completion and
cancellation. A request records its first failure once; the categories do not
change provider-facing errors or retry decisions. Summary records use the same
allowlist. No prompts, source, arguments, reasoning, paths or raw provider errors
are kept.

Adapter receipts retain the latest observed rejection as `last_upstream_error`
with an integer HTTP status and an allowlisted numeric `error.code`, or `unknown`.
Only codes 400, 401, 402, 403, 408, 429, 502 and 503 are retained from the
standard JSON error envelope. Messages, metadata values, account amounts and
arbitrary codes are discarded. Parsing uses at most 16 KiB of an already bounded
response; a body read failure preserves the observed HTTP status. Concurrent
rejection bodies cannot overwrite a later observed rejection. The
`OCR upstream_error` summary revalidates these fields and uses the last non-null
rejection in receipt order, separately from cost and usage accounting.
OpenRouter-specific `reason` parsing remains limited to historical receipts from
that retired route. Older receipts with status/code but no `reason` report
`reason=unknown`; receipts without status/code report this diagnostic as
unavailable. Preflight and stack topology receipts retain their existing bounded
diagnostic behavior.

Draft `OCR coverage` log and summary lines also include the existing sanitized
`failure_classes` counts (`budget`, `provider`, `timeout`, or `other`) from the
outcome diagnostic. These are OCR coverage-item classifications, independent of
the adapter's provider-budget reasons. They do not identify an individual
request or establish an account-spending cause. Missing coverage evidence is
`unknown`; raw failed-item reasons, paths and arbitrary classifications stay private.

History diagnostics retain the existing total misses and add one reason for
each miss: the fallback lacked usable reasoning, no exact reasoned turn matched,
or the reasoned turn was ambiguous. A valid exact-prefix hit remains preferred.
These reasons describe lookup conditions; they do not identify the caller
transformation that caused one. They expose no message-derived identifiers or
reasoning and do not change replay recovery or rejection behavior. Older
receipts without the reason fields report the breakdown as unavailable.

Shutdown refuses new work and aborts active requests before attempting its single
diagnostics write. The listener closes after that attempt, so the stop receipt
precedes artifact upload. A bounded drain records `unfinished_requests` when
accounting could not settle; such a snapshot is incomplete. Write failures emit
a fixed warning and preserve cleanup. Draft jobs attempt to upload only the fixed
diagnostics JSONL file even after startup failure, with seven-day retention and a
warning when absent.

Sanitized diagnostics remain available for seven days; rejected raw result
artifacts retain their existing one-day lifetime.

Each cost summary is printed in the job log for `gh run view --log` as well as in
the GitHub job summary.

Draft, individual final, and stack code-review jobs also summarize estimated
cost and caching savings after cleanup. Draft estimates cover the adapter.
Manual estimates additionally cover the existing tool-access preflight and,
for stacks, the topology request. Direct calls record content-free stage-tagged
usage in the same job-specific diagnostics file, before caller validation;
a rejected answer can still have complete, chargeable usage.
They sum the aggregate counters once per invocation, including retries and
resumes. The comparison prices
the same input/output tokens with and without reported caching; cached input
remains part of the full prompt token total. Missing or malformed diagnostics,
unfinished requests, unaccounted upstream attempts, and incomplete usage/cache
reports make the estimate unavailable instead of assuming zero spend. An adapter
with no requests reports zero. Before each manual OCR launch, the workflow saves
its expected invocation count separately in step outputs; this includes resumes
and incremental stack layers. Summaries reconcile those counts and the direct
step outcomes against observed receipts. Missing or extra receipts block the
combined estimate while independently complete stage estimates remain visible.
When every expected receipt is present and unaccounted attempts are the only
obstacle, the summary additionally estimates cost and caching savings for
reported responses only. It includes valid recorded usage even when a later
acceptance check rejected the response. The full invocation estimate remains
unavailable, and the partial report names the number of responses priced and
attempts without usage. It never assigns zero cost to those attempts or presents
the subtotal as a complete bill or guaranteed lower bound. Other invalidity,
missing usage/cache data or unfinished requests suppresses the combined subtotal.
An explicitly skipped stage with zero expected invocations is labeled `not_run`.
Summary steps are non-blocking. Logs distinguish OCR's uncached-input-plus-output
budget basis from full provider usage and estimated USD. Failed task responses
may have provider usage without contributing to OCR's result counters; this does
not change budget arithmetic.

The log and job summary include fixed `OCR cost` records with stage, status,
reason codes, expected/observed receipt counts and allowlisted usage/cache
coverage counters. Missing files, malformed receipts, invalid counters,
unaccounted attempts and unfinished requests have distinct reasons; raw errors,
paths and unknown receipt fields never enter these records. The CLI form is
`summary <receipt-path> adapter=N [preflight=N] [topology=N]`; draft reporting
defaults to one adapter lifetime.

Each MOAT profile in `ocr-mistral-adapter.cjs` holds its USD reference rates per
million tokens from [MOAT's pricing reference](https://commandcode.ai/docs/moat),
checked 2026-11-26. `moat-flash` maps `z-ai/glm-5.3-flash` to $0.045 fresh
input, $0.009 cached input and $0.15 output. `moat-advisor` maps
`zai-org/GLM-5.3` to $0.49 fresh input, $0.091 cached input and $1.54 output.
Main-review and advisor estimates remain separate before combining, even though
both use `CMD_API_KEY`. New receipts include exact profile/model identity, and
summaries refuse to apply one profile's rates to another profile's receipts.
Refresh the rates and snapshot marker together when MOAT pricing changes.
These estimates use membership token rates and exclude the membership fee,
taxes and runner costs.

### Provider unavailable or paused

Set the repository variable `OCR_PROVIDER_PAUSED` to `true` to pause model calls
in new eligible OCR runs. Unset it or set it to `false` to resume on the next
normal event. Invalid values fail closed. Changing the variable requires
maintainer authority; neither pause nor resume triggers replay or backfill.
Existing admission, activation and final-review authorization still apply.
Already-running jobs use the value resolved when they started.

A confirmed numeric upstream HTTP 402 latches provider unavailability for that
review invocation. Subsequent main and advisor requests are refused locally;
already-dispatched requests may finish and retain their usage. The adapter
returns a fixed payment error instead of translating it into a transient 502.
The payment status does not identify whether an allowance, credit balance or
billing setting caused the rejection.

During a manual individual or stack code review, an HTTP 429 pauses both OCR
workers within that attempt. The adapter honors a positive `Retry-After` in
seconds or an HTTP date. Otherwise the first pause lasts 30 seconds and repeated
throttling doubles it up to two minutes. One waiting request tests recovery.
The SDK still owns retries. Waiting uses the existing request and review time
limits and counts toward neither upstream attempts nor provider latency.
Preflight, advisor and topology calls keep their existing behavior.

A finding can quote a source line containing backticks by using a longer
backtick delimiter on both sides. Resume and publication validate the same
three-line prefix. A valid finding cannot make incomplete coverage publishable.

Draft runs emit `OCR availability status=unavailable` and preserve valid partial
findings. An early rejection can leave no OCR result; coverage and cost remain
unknown where receipts are missing. Successful handling of this advisory does
not establish a passed review. Publication still requires a validated result for
the frozen head and an open draft PR. Malformed results and unrelated execution
failures remain failures.

Individual and stack final reviews remain blocking while unavailable. Their
fixed reason appears in logs, summaries and the authoritative final status.
Payment rejection prevents later resume attempts, stack ranges and topology
calls through the existing failed-stage dependencies. No clean evidence is
published. Models, maximum reasoning, token budgets and accounting are unchanged.

The shared action supplies the draft pause interface. Existing callers need an
immutable pin to a release containing this behavior after it merges; source
publication alone does not activate it in pinned adopters.

To investigate scheduling delays, read the existing workflow `created_at` and
`run_started_at`, then each job's `created_at`, `started_at` and `completed_at`
through `gh api`. Job-created-to-start time is pending time; the timestamps alone
do not identify runner availability or concurrency-lock contention. Compare the
OCR step duration separately before changing job boundaries or timeouts.

Draft reviews use the repository-owned runner with the unchanged OCR 1.13.0
CLI and publisher helper pinned to upstream commit
`1672852136fc87748249d22bce0819f33419ea79`. The runner emits the same bounded
progress events described below, including heartbeats and process exits. Raw
result JSON and stderr remain in private runner scratch and are not uploaded.
The sanitized outcome artifact and logs distinguish selected, completed, failed,
reused and waived coverage; a partial result remains advisory and emits a warning.
Sticky summaries, incremental comment deduplication, low-severity routing and
existing OCR reasoning, budgets, timeouts and retry behavior are preserved.

The draft adapter recognizes the pinned CLI's planning task affinity shape and
returns a local outline for a one-file group with at least 500 added and removed
lines combined. It lists changed hunk coordinates and available declaration
landmarks from the supplied diff. The full diff remains in the review.
`local_outlines` counts these substitutions separately from provider usage.
Other planning calls supply guidance only from a `stop` response with nonempty final text. Truncated
or empty plans reach the stock CLI as an empty answer without reasoning, using
its existing continue-without-plan path. HTTP success, original finish reason,
returned usage and private native history remain intact; this adds no provider
request or retry. Main-review reasoning and unrecognized task identities retain
their existing handling. The separate final-review adapter is unchanged.

`OCR planning` logs and summaries count recognized responses as `usable`,
`length`, `empty` or `invalid_finish`. `status=complete` means those diagnostic
counters are available; `usable` identifies completed final plans. Missing or
unfinished diagnostics report `status=unavailable`. Counters contain no affinity
keys or response content. The CLI's `phase_completed phase=planning` progress
event records that its planning request returned; it alone does not prove usable
guidance. Raw usage journals retain the original response sizes and finish reason
before the compatibility projection, and aggregate accounting remains unchanged.

The draft job builds the pinned OCR source with its draft-only patch and checks
the executable's patch identity before starting the review. A successful first
pass with no confirmed findings finishes without a second-pass event. In the
second pass, Flash checks each selected file for an additional concrete failure mode. It
reports a verified defect immediately and closes a ruled-out case once the files
are checked. On the first model dispatch with four minutes or less left on the
group deadline, the CLI appends one reminder to finish the
current candidate. An in-flight request receives the reminder on its next turn
if time remains. The draft adapter receipt records the first request that
dispatched the reminder in `first_wrap_up_dispatch`, or `null` if none did.
The reviewer still has to call the completion tool itself.

For stock draft memory compression, the adapter returns summary text only when
the provider finishes with `stop`, supplies visible text and requests no tools.
An unusable answer returns empty text, so OCR keeps its working history. A
repeat of a recently skipped, identical compression request returns empty
locally. The adapter retains only request digests for this check.
`OCR draft compression` reports usable replies, skipped replies and local repeat
skips. These counters describe what the adapter sent to the CLI. The CLI decides
whether to install a summary in a continuing review. Paid responses keep
their original usage receipts.

Manual individual and stack code reviews use human-audience progress through the
adapter's `OCR_ADAPTER_PROGRESS_FD=3` opt-in. Their shell functions bind descriptor
3 to the live log before redirecting raw stderr to its existing private file.
The adapter reconstructs only known event/tool/phase identifiers and bounded
numeric counts; it discards arguments, paths, group/session identities, raw
errors, unknown lines, and overlong records. Logging failures are best-effort,
and the child receives neither the descriptor nor the option selecting it.
While quiet, the wrapper emits a heartbeat no more than once per minute with
elapsed and idle milliseconds. After cleanup it emits one `process_exited`
event with the exit code and boolean signal/spawn-failure flags. This records
process termination; validation and publication still determine review success.
Its timer is unreferenced and cleared on exit, and all lifecycle events use the
same filtered descriptor.
Fatal CLI lines produce at most one fixed `cli_error` event per process with
`review_failed` or `cli_failed` and an allowlisted classification
(`budget`, `provider`, `timeout`, `git_diff`, `merge_base`, or `unknown`). Git
input failures match the pinned CLI's fixed root prefixes; paths, revisions and
Git error details stay private. Arbitrary error messages and
continuation lines remain private. On nonzero CLI exit, the manual attempt
functions also call `diagnose-ocr-failure` to emit content-free coverage counts
and failure classes from any result JSON. Missing or malformed output produces
fixed safe diagnostics. This reporting never validates or resumes the result,
and a reporting failure preserves the original CLI exit status.
The adapter cleans up at direct child exit, then drains stderr for at most one
second before closing its read end. A descendant retaining the writer
cannot hold the job open. This preserves final output and the direct child's exit
code across full, range, and resumed reviews. Previews remain silent; findings still
arrive as one validated JSON document.

A main review response with `finish_reason: length` and a `task_done` call is
refused with HTTP 422 and is never retained as replayable native history. Its
usage and `truncated_completions` counter remain visible in diagnostics. This
does not make OCR's own aggregate budget strict or prove that the engine accounted
for usage in rejected HTTP responses.

Manual individual and stack reviews explicitly use `--concurrency 2`; automatic
draft reviews retain concurrency four. Fewer in-flight groups limit simultaneous
work and can reduce budget overrun, at the cost of longer elapsed time. OCR's
aggregate budget is reactive and can still be exceeded by in-flight, queued and
grace calls. The unmodified 1.13.0 binary completed identical synthetic coverage
at concurrency eight, two and one; changing concurrency alone did not reduce
total tokens for completed runs. Budget-exhausted synthetic results remained
rejected by the existing validation and resume gates. This offline evidence does
not establish live cache savings or completion within the configured allowance.

The [manual review launcher](../.github/scripts/run-final-ocr.sh) measures
elapsed time from job start. Setup and coverage previews count toward the
80-minute individual or 70-minute stack code window. The rest of the 90-minute
job covers cleanup and publication, plus topology for a stack. Each incremental
range gets an equal share of the remaining time when it starts. Later ranges
can use time saved by earlier ones. A resume keeps its range's deadline.

Before each attempt and again after preview, the launcher requires at least
three minutes left. With ten minutes or more left and a resume still available,
the first pass holds back half the window up to ten minutes. Each attempt
reserves one minute for shutdown. The step summary reports the remaining time,
adapter lifetime and task timeout. At expiry the adapter emits
`adapter_lifetime_expired` and cancels active model and advisor requests.
For up to 40 seconds, active and queued model calls receive a local HTTP 410
so the client can record unfinished groups without retrying a closed socket.
If the CLI is still running, the process group receives TERM, then KILL after
another 15 seconds.
A hard timeout fails the review. A valid partial result can use the existing
single resume with the remaining time and tokens.

OCR's `--timeout` applies separately to each file group. The launcher caps it
at the whole minutes available to the adapter, up to 45 for individual reviews
and 30 for stacks. It sets `OCR_LLM_TIMEOUT` to the same duration in seconds
for each HTTP request. Other adapter callers retain the 50-minute lifetime
default. Automatic draft review retains its 480-second request timeout.

The adapter's fixed upstream endpoints use native HTTPS under the existing
AbortControllers. Node's fetch transport has independent
[300-second header and body deadlines](https://undici.nodejs.org/api/Client),
which otherwise preempt the configured OCR and adapter deadlines. Adapter
forwarding uses one HTTPS request, retains TLS verification, refuses redirects
and requests uncompressed JSON for the existing bounded body reader. The direct
request helper shares that default transport, while the workflow's preflight
and topology wrappers still inject fetch with their existing 30-second and
120-second deadlines. Those deadlines must stay below fetch's limit while that
injection remains. No transport retry or dependency is added.

The draft, individual and stack review jobs disable OCR's background updater
with `OCR_NO_UPDATE=1`, including the installation version check. OCR 1.13.0
otherwise starts a background global npm update even for `ocr version`, so a
pinned installation alone does not keep the executable immutable. That
background reinstall deletes and re-extracts the package while the same job
starts its review, so a job without the guard fails on module resolution
instead of reviewing the diff. `ocr-self-update-guard.test.cjs` fails any
workflow job that runs the action without the guard. Each review
attempt verifies the pinned version before running. Process failures retain
their exit code and write only a fixed stage, exit status and numeric output
sizes to the job summary: stdout for that attempt and explicitly labelled
`stderr_total_bytes` accumulated across the step's attempts. Raw version failures, stdout, stderr and provider
configuration remain suppressed. An execution error is not a clean review;
cleanup and final-status failure handling still run.

## Obsolete validation cleanup

From the repository root, inspect candidates with the host GitHub CLI:

```bash
node .github/scripts/ci-obsolete-runs.cjs
node .github/scripts/ci-obsolete-runs.cjs --run-id <run-id>
```

After reviewing exact IDs, apply normal cancellation:

```bash
node .github/scripts/ci-obsolete-runs.cjs --apply --run-id <run-id>
```

The utility accepts allowlisted PR and push validation runs in five cases: the
PR is closed; the run's old head has a verified current replacement in the same
workflow; the run is still queued while a newer run of the same workflow already
covers the same current head; the run is a push run behind the branch's current
tip, and the tip's run of the same workflow is active or already successful; or
the run is a PR run whose pull-request binding is gone because the head branch
was deleted after merge, and that branch no longer exists with no open PR
referencing it. The queued-duplicate case exists because a push and a
pull-request event for one branch use different concurrency groups, so both can
create a run for the same head; the older queued entry has consumed no runner
time and the newer run carries the authoritative plan. Each case revalidates
repository, workflow, PR, head, branch and attempt before cancellation and
checks the terminal result. The utility never cancels by age, and excludes
manual runs, image publication, deployments and final-review status writers.
A run that has not yet reached a runner rejects cancellation with HTTP 409 or
422; that run is reported as deferred and the batch continues with the next ID,
while any other cancellation error still stops the operation.
Incomplete API evidence stops the operation. If a verified obsolete run retains
an `always()` tail, `--apply --force --run-id <run-id>` first attempts ordinary
cancellation, then revalidates before force cancellation. Unconfirmed readback
stops further work. This utility is manual; no recurring cleanup is installed.

Unrelated issue comments are filtered before Final AI review allocates its
trusted-policy runner. PR lifecycle status handling and exact review commands
retain their existing authorization and serialized status locks.

## Public ARM64 runner operations

### Priority pull-request validation

A maintainer can request the paid validation lane with the `ci:priority` label.
The lane is disabled unless `PRIORITY_CI_ENABLED` is exactly `true`.
`PRIORITY_CI_CANARY_PR`, when present, limits admission to one exact PR number. Optional
`PRIORITY_CI_CANARY_HEAD_SHA` and `PRIORITY_CI_CANARY_BASE_SHA` freeze its
source inputs; `PRIORITY_CI_EXPIRES_AT` denies admission after an absolute
deadline. Set all four in a finite qualification packet before enabling it.
For a fully pinned finite canary, optional
`PRIORITY_CI_CANARY_JOB_TIMEOUT_MINUTES` sets each paid compute job to an integer
from 1 through 15 minutes. It requires all four matching canary controls above.
Invalid or incomplete values deny priority, and expiry is checked again after
admission evidence is collected. An unset value preserves existing job limits;
ordinary hosted execution retains its own limits. The duration covers checks,
secret scanning, suites, both translation legs, selected image builds, and the
Playwright build and every selected shard. A short duration can cause genuine
validation failure without reducing the selected coverage.

Before enabling this control, verify that the frozen candidate workflows, the
`v3` executors they call and the trusted router all contain its implementation.
Older definitions cannot acquire it retroactively. Reserve the exact selected
matrix against runner rates, billing rounding and margin; per-job timeouts do
not enforce an account spending limit. Admission expiry prevents new selection,
while submitted jobs retain their timeouts and continue.

Apply the label to an open ready public same-repository PR. Subsequent pushes
remain eligible while labeled. Removing the label changes future selection;
already submitted jobs retain their assignment and continue.

Trusted preparation verifies the current head and base, the latest label setter's
write/maintain/admin permission, the exact first run attempt and complete prior
run inventory. The first priority invocation for each workflow/PR/head/base owns
the request even if it fails or is cancelled. Label reapplication and job reruns
do not authorize another paid attempt. A new head or base is a new validation.
Missing, stale or ambiguous evidence denies paid admission. A denied label-only
event does not publish a passing required context; ordinary source events retain
normal validation. Exact legacy Playwright tickets, burst grants or admission
endpoints conflict with a priority request and must be independently reconciled.
Ordinary unlabeled execution keeps the existing admission behavior.

Independent compute jobs use fixed WarpBuild runners: x64 suites, secret scans,
translation builds and affected image builds, plus the existing ARM Playwright
build and canonical shard matrix. Dependencies still apply: Playwright builds
once before its eight full-plan shards run in parallel. No shared matrix cap
serializes the shards. Filtered or bounded plans retain their actual smaller
coverage; a priority label does not prove an unfiltered suite ran. Suites with a
single job select and report on their paid runner. The admission router and the
`priority-status` reporter around each executor stay hosted by default, so a
priority run still waits for a hosted runner before and after its paid work.
`PRIORITY_CI_HELPER_RUNNER` names another runner label for these two jobs in every
priority workflow except Playwright. The router then runs before admission, so
each labeled push costs a few short paid jobs even when admission is denied. The
`priority-status` job belongs to the pull request's own workflow, so the runner
group must accept workflows other than the `v3` executors. Leave the variable
unset if the group does not, because the job would never start. Publication-only
pushes retain hosted runners.
Runner startup, dependencies and external services can still delay execution.

The canonical workflows generate their priority-only execution envelopes with
`node .github/scripts/priority-ci-workflows.cjs --write`. Edit the canonical
workflow, regenerate and format the envelopes; CI checks parsed semantic parity using
`node .github/scripts/priority-ci-workflows.cjs`. The same check requires each
caller to reference its executor as
`uzh-bf/klicker-uzh/.github/workflows/<name>-execution.yml@v3`, like the
Playwright caller. GitHub keeps a branch reference resolvable across squash
merges and deleted task branches, so a caller needs no commit pin and no
retention tag.

A priority run therefore executes the envelope that `v3` holds when the run
starts, on every base branch. A pull request that changes a canonical workflow
gets its changed envelope in priority runs only after it merges to `v3`;
validate such a change with an ordinary hosted run. A priority run for an
integration branch whose envelopes differ from `v3` executes the `v3` suite,
so settle that difference before admitting priority there. Change the interface
of an executor in a pull request of its own, before a caller relies on it.
Removing or renaming an executor on `v3`, or adding a required input to it,
stops its callers on every branch and open pull request from starting until
they follow. A runner-group workflow restriction names an executor at
`refs/heads/v3`.

Verify that the next ordinary GitHub run creates jobs after a caller or an
executor interface changed. Paid runner, artifact, aggregate and billing
acceptance require their own evidence.

Activation requires a finite operator packet covering the exact runner-group
allowlist, preserved repository selection and other policy fields, one validation,
spending reservation, deadline, billing reconciliation and independent rollback
of each owned setting. Removing admission prevents new selection and preserves
submitted jobs. The enable switch is not an atomic account spending ledger;
several labeled PRs and subsequent pushes can create concurrent paid work.
Keep operational values, access and billing receipts outside source and artifacts.
No external admission service or new secret is required by this route.

### Opt-in WarpBuild overflow

The trusted execution envelope can place an explicitly admitted ready public
pull request on WarpBuild instead of the persistent public pool. It keeps the
`public-pr` trust lane, canonical plan, shared artifacts, service topology and
restore-only caches. The provider is a separate field in route metadata.
Routine checks, preparation and required status reporting remain GitHub-hosted.
Drafts, forks, bots, pushes and the force-hosted override retain their existing
behavior. This is operator-selected overflow, not automatic queue migration.

`PUBLIC_PR_PLAYWRIGHT_WARPBUILD_ADMISSIONS` is a JSON array of at most three
tickets. Each ticket has exactly these string fields:

- `runId`, `runAttempt`, `pullRequestNumber`: positive decimal identities.
- `headSha`, `baseSha`, `controlSha`: full lowercase commit revisions from the
  candidate event and the actual resolved reusable workflow.
- `expiresAt`: an absolute timestamp after preparation and at most four hours
  ahead. Expiry bounds selection, not the lifetime of already submitted jobs.

Unset, empty, malformed, duplicate, expired or mismatched tickets allocate no
cloud work; the normal backend remains available. A new head, base, control,
run or attempt needs a new ticket. Existing callers need no new input.
The normal caller accepts the provider and attempt outputs and
rejects stale paid attempts in its required reporter. Both paid jobs also check
the attempt independently, including a failed-job rerun that reused preparation.
The existing `should_run` output becomes false on a stale paid attempt, so older
required reporters also reject missing coverage rather than accepting skipped jobs.
Admitted waves bypass equivalent-result reuse so they produce actual evidence.

Cloud execution uses Ubuntu 24.04 ARM8 for the build and ARM4 for each shard,
with one test worker and a 45-minute execution timeout per job. Runner selectors
are fixed by trusted metadata: the cloud group is `Default`; unadmitted public
jobs keep their exact `public-pr-arm64` group and build/shard role labels.
This retains ARM's existing email-test exclusion; hosted coverage remains
necessary. Provider selection does not change full-plan coverage requirements.

Before installing tickets, an operator must approve the finite submission and
spending envelope, reserve whole-wave exposure including unresolved prior and
in-flight costs, and read back narrowly scoped runner-group access to this
repository and this reusable workflow at `refs/heads/v3`. Keep live access and
billing receipts private. No new API key is required when billing is reconciled
from operator exports. Ticket count and expiry are not an atomic monthly cost
limit. Reporting lag and cancelled/failed setup can still incur costs.

A queued job keeps its original runner assignment. Moving an existing run needs
a separately approved full workflow rerun after the previous attempt is
terminal, with a ticket for the next attempt and actual resolved control.
Never silently retry paid work. Removing tickets prevents new admission; it
does not cancel submitted work. Stop admission on correctness failure,
unexplained billing or insufficient reservation. Accept a wave only after its
actual build, consuming shards and aggregate pass, and reconcile job-linked
charges before expanding. Keep fixed capacity available during qualification.

Source publication alone changes no group policy or admission variable. The
historical trial workflow remains separate and disabled.

#### Reserved burst admission

An optional coordinator can reserve a validation during trusted preparation,
after the canonical plan is validated and before runner selection. Skipped
plans make no admission request. Configure `PUBLIC_PR_PLAYWRIGHT_WARPBUILD_ADMISSION_URL`
only through an approved deployment packet. Its value is an HTTPS endpoint
ending in `/admit`, with no query, credentials or fragment. An absent endpoint
keeps the manual-ticket behavior. The client makes one bounded request, never
retries a paid attempt, and keeps ordinary routing on denial or an unavailable
response. Existing exact manual tickets take precedence.
Failed requests emit only a fixed warning, without tokens, endpoints or
coordinator reasons; a lost response still retains its reservation.

The caller forwards `id-token: write` for hosted trusted preparation. Candidate
build and shard jobs explicitly retain only `contents: read`. Preparation
requests audience `klicker-playwright-admission`. The coordinator verifies the
GitHub signature, issuer, audience, repository ID, public PR event, run/attempt,
PR ref and exact trusted reusable workflow revision. It independently verifies
the current open, ready, same-repository PR and the single active preparation
through host `gh`. A changed source, ambiguous invocation, started workload or
incomplete API response admits no cloud work. Legacy callers without identity
token access keep ordinary routing.

`util/warpbuild-admission-server.cjs` is a Node 24 operator program. Its database
and configuration belong in an owner-only directory outside the repository.
Use a local filesystem with SQLite locking and durable storage; shared network
filesystems and multiple independent database copies are unsupported. The
database initializes once per approved burst and cannot reset its limits. The
source provides no deployment, daemon installation, TLS configuration or
credential provisioning. See [ADR 0052](adr/0052-private-playwright-admission-reservations.md).

The local commands are:

```bash
node util/warpbuild-admission-server.cjs init /private/operator/state.sqlite < /private/operator/policy.json
node util/warpbuild-admission-server.cjs billing /private/operator/state.sqlite < /private/operator/billing.json
node util/warpbuild-admission-server.cjs serve /private/operator/state.sqlite /private/operator/config.json
node util/warpbuild-admission-server.cjs reconcile /private/operator/state.sqlite < /private/operator/receipt.json
node util/warpbuild-admission-server.cjs disable /private/operator/state.sqlite
node util/warpbuild-admission-server.cjs status /private/operator/state.sqlite
```

Paths above are placeholders. Keep command output and all files private. Serve
binds loopback port 8080 and exposes only `POST /admit`; ledger administration
is local. A later deployment must supply an approved HTTPS ingress, request
limits, service supervision, durable storage and existing read-only forge
authentication. Neither the PR nor the endpoint receives the forge credential.

The private policy supplies `windowId`, `expiresAt`, `controlSha`,
`maxSubmissions`, `maxConcurrent`, `budgetMicros`, `reservationMicros`,
`accountLimitMicros`, `historicalLiabilityMicros`, `maxBillingAgeSeconds` and
`ticketSeconds`. Amounts are nonnegative integer millionths of one currency,
used consistently for the burst, account and receipts. The window lasts at most
24 hours; at most two unreconciled validations may coexist. Billing observations
are at most 15 minutes old. Issued tickets retain a one-minute clock margin
below the client's four-hour lifetime ceiling. Start with one
concurrent validation. All operational values require the finite operator
packet; the source supplies no spending defaults.

The configuration contains `repository`, its decimal-string `repositoryId`,
decimal-string `groupId`, the complete approved `selectedWorkflows` list,
`workflowRef` and `audience`. Every admission rechecks the group restrictions
and exact repository/workflow selection; unknown or changed access denies it.
The repository and reusable workflow are fixed to
this public repository and its normal `v3` execution envelope. Billing input
contains `observedAt` and `reportedMicros`; observations must be monotonic.
The operator accounts for unrelated usage and retained historical liabilities
before refreshing headroom. Reported spend plus all window charges and holds is
conservative: it can count a reconciled charge twice rather than omit exposure.

Reconciliation supplies the original `identity` and a `receipt` containing
`terminal: true`, `completeBilling: true`, boolean `successful`, integer
`actualMicros`, and `receiptSha256` binding the privately inspected evidence for
that validation. The same receipt cannot settle a different reservation.
These are operator attestations, not an automated billing verifier. Only after
checking every actual producer, aggregate and job-linked charge may the operator
release a hold. Failure or an overrun permanently disables further admission
for that window. An expired ticket, cancelled job, lost response or coordinator
restart alone never releases a hold or resets the submission count.

Disabling admission prevents future ticket responses; it cannot retract a
response already delivered or stop submitted jobs. Preserve those jobs and
reconcile them. Before enabling a successor window, reconcile the predecessor
or explicitly carry its unresolved liabilities into the approved policy.
This is bounded operator-enabled burst admission. Queue-pressure activation,
automated billing collection and comparative speed qualification remain later
work; source tests do not establish them.

Run the policy reconciler from a trusted administrator checkout. Both modes
accept `GH_TOKEN` or a hidden prompt for a short-lived fine-grained token;
`--check` needs organization
Self-hosted runners read access and `--apply` needs write access, plus repository
Metadata read access. Revoke the token after the verified readback.

```bash
util/reconcile-public-pr-arm64-runner-group.sh --check
util/reconcile-public-pr-arm64-runner-group.sh --apply
```

The exact target is selected access to `uzh-bf/klicker-uzh`, workflow
restrictions enabled, and only
`uzh-bf/klicker-uzh/.github/workflows/public-pr-playwright-shards.yml@refs/heads/v3`.
The script fails on inherited or read-only policy, extra repositories or
workflows, and runner membership other than `public-pr-arm64-01` through `-08`.

### Public build and shard scheduling roles

The public build job additionally requires `playwright-build`; public shards
require `playwright-shard`. Both retain the same group and generic labels.
Use one already-active dual-role runner per physical host. Other approved active
runners receive only the shard role; held runners receive neither role.
GitHub schedules one job per runner, so this limits builds to one per mapped
host while keeping dual-role runners available for shards. A build can wait
behind a shard. This does not reserve build priority, cap memory, qualify another
active slot, or prove natural failure recovery. Hosted fallback is unchanged.

The same policy CLI has separate role modes. Prepare a complete, task-private
JSON map with a root `runners` array covering all eight exact identities. Each
entry has `id` (numeric GitHub runner ID), `name`, `host` (verified physical-host
alias), `state` (`active` or `held`), `roles`, and `priorCustomLabels`. Use
`["build", "shard"]` for the one active build runner on each of the two hosts,
`["shard"]` for other active runners, and `[]` for held runners. Capture every
prior custom label exactly as returned by the API, including unrelated labels
and any existing role labels. The desired set preserves unrelated labels and
replaces only the two role labels. Real maps, receipts and host observations
belong outside the repository and CI artifacts.

```bash
util/reconcile-public-pr-arm64-runner-group.sh --check-roles "$PRIVATE_ROLE_MAP"
util/reconcile-public-pr-arm64-runner-group.sh --apply-roles "$PRIVATE_ROLE_MAP" \
  --receipt "$NEW_PRIVATE_RECEIPT"
```

Read permission suffices for role checks; role apply needs Self-hosted runners
write permission and a separate `APPLY PUBLIC PR RUNNER ROLES` confirmation.
Neither role mode repairs group access or changes membership, registration or
services. Both require the exact locked policy, complete API responses and
ID/name agreement. Checks verify the complete desired custom-label sets.
Apply initially requires every runner idle, active runners online and held
runners offline. It compares every prior custom-label set before any write, rechecks
group policy and the target's labels before each write, and verifies all desired
sets again at completion. During the batch, every runner whose labels have not
yet been verified must remain idle. Already-verified runners may start queued
role-specific jobs while the remaining idle runners receive their labels. A busy
unverified runner stops further writes. An API denial blocks the operation; it never grants
permission to expand credentials.

The map is an operator assertion about physical hosts and held services. GitHub
metadata cannot prove that mapping or service enablement. Before a separately
approved rollout, verify the actual hosts and service states, record the current
dispatch variable, pause new public dispatch and drain already-planned, queued
and running generic-lane jobs. A route-variable change cannot reroute those jobs.
Use one operator for the window: label writes are sequential. This tool has no
atomic multi-runner transaction or compare-and-swap protection. Install/read back labels before
the normally approved source merge, verify the merged selectors, then restore
and read back the exact prior routing value. Preserve all active/held service
states and existing capacity.

Apply creates a new owner-private JSONL receipt before the first API write. It
records complete prior/desired sets, attempted writes and verified readbacks.
Only a terminal `complete` record attests the full batch; an interrupted or
`stopped` batch is unverified even if some writes succeeded. On failure, stop new
writes and retain the recorded dispatch pause. Use the receipt for separately
approved recovery after fresh reads; never overwrite concurrent label changes.
Before source merge, recovery restores exact prior labels and verifies generic
routing compatibility before restoring dispatch. After source merge, retain role
labels for queued role-specific work; rollback needs an approved source revert
and drain before restoring labels. Removing labels does not stop assigned jobs.

Verify actual build, shard and required aggregate producers after rollout, with
assignments covering both approved hosts and bounded host health readback. Green
source CI or a successful label API response does not establish live acceptance.

### Existing host recovery policy

Check both existing hosts from the administrator machine before applying the
optional optimization. Verify and register both SSH host keys before running
the controller; unknown or changed keys are rejected. Pause new workflow
dispatch to the pool and let active jobs finish before applying changes.
`--check` streams the checksum-verified payload and
makes no persistent remote change. `--apply` is rerunnable, requires both hosts
to be idle, and asks once before changing either host.

Public-PR runner units use `Restart=on-failure`, `RestartSec=60`,
`StartLimitIntervalSec=600`, `StartLimitBurst=3` and `OOMPolicy=stop`.
An intentional service stop remains stopped; repeated failures exhaust the
start limit instead of restarting indefinitely. An OOM can fail the unit even
when its wrapper exits successfully. Inspect the unit result and kernel log
before clearing a start limit or bringing held capacity back online.

The host reconciler owns the complete unit, accepts only the known legacy or
current template, and rejects unmanaged drop-ins. It preserves active, inactive
or failed state and enabled or disabled state. A policy-only update reloads
systemd without starting held services. Hook changes restart only already-active,
idle services whose own hook settings changed. Use this reconciliation path for
registered runners; reprovisioning retains its archive-integrity checks and is
not an update mechanism for runner binaries that have self-updated.
Both modes print each service's `ActiveState` and `UnitFileState`; matching
configuration does not imply that every runner is online. Held services load
updated hook settings when an operator next starts them.

Applying the policy, activating runners and planning a reboot are separate
operator decisions. Disabled services remain disabled, but enabled services
can start on reboot even if reconciliation preserved their stopped state.
Recovery does not establish safe capacity: runner-service memory limits would
not constrain Docker containers in separate scopes. Qualify cold builds before
choosing container limits or enabling more slots.

```bash
util/reconcile-public-pr-arm64-pool.sh \
  --check \
  --host-a "$VM_A_IP" \
  --host-b "$VM_B_IP"

util/reconcile-public-pr-arm64-pool.sh \
  --apply \
  --host-a "$VM_A_IP" \
  --host-b "$VM_B_IP"
```

After applying, inspect a bounded UTC interval on each host and correlate
`run_id` and `runner` with the GitHub job summary and step timestamps:
Set `RECONCILE_START_UTC` and `RECONCILE_END_UTC` to the actual apply interval.

```bash
sudo journalctl \
  -t actions-runner-telemetry \
  --since "${RECONCILE_START_UTC:?set the apply start time in UTC}" \
  --until "${RECONCILE_END_UTC:?set the apply end time in UTC}" \
  -o cat
```

Record one row per job with run ID, runner, GitHub start/completion, install and
build seconds, exact cache-hit flags, shard setup and test seconds, host load,
available memory, Docker-disk pressure, conclusion, and artifact. This separates
cache misses, host contention, service setup, test structure, and scheduling;
do not infer one cause from total duration alone.

### Build task concurrency

The shared Playwright build action uses Turbo task concurrency four for both
`public-pr` and `hosted`, on bounded and full application build graphs.
Unknown routes fail before a build starts. The full graph still
builds Prisma separately, and missing bounded filters still select the complete
graph. This limits overlapping Turbo tasks, not subprocesses or container memory.
Browser worker counts and runner activation are independent.

Qualify the memory and duration trade-off before increasing capacity. Record a
matched concurrency-four control before merging a changed shared action: an old
candidate head still loads orchestration from trusted `v3`. Count every build's
automatically scheduled shards and aggregate in a trial budget. Incomplete
sampling or unmatched source, host, graph and cache conditions cannot establish
an improvement.

### In-job resource samples

Build and shard telemetry artifacts also contain `playwright-resources-*.jsonl`.
The command wrapper samples every ten seconds for up to one hour (361 rows).
Prisma and application builds have separate files; shard samples span service
readiness and tests. Sampling failures do not change the wrapped command result.
Artifacts retain the existing seven-day lifetime. No VM update is required.

Samples contain numeric observations, scope labels and timestamps. CPU tick order
is user, nice, system, idle, iowait, irq, softirq, steal; guest ticks are already
included in user/nice. Compute interval shares from successive counter deltas,
not cumulative totals. Pressure totals are microseconds; divide their deltas by
elapsed microseconds. Missing metrics are null, not zero. Counters describe the
system visible from the container, not exclusive usage by its job.

`cgroupMemory` adds cgroup v2 `currentBytes`, `peakBytes`, `anonymousBytes`,
`fileBytes`, `kernelBytes`, and cumulative `high`, `max`, `oom` and `oomKill`
event counts. Membership and mount metadata resolve the wrapper's current
cgroup and descendants; the artifact contains no cgroup path or process data.
Unsupported, inaccessible or malformed counters are null, never inferred from
a parent cgroup. The existing procfs fields retain their system-wide scope.

Peak memory is the cgroup's lifetime high-water mark, including file cache,
not a peak of anonymous memory or necessarily a peak of the wrapped command.
The sampler never resets counters. Compare event deltas within the same scope;
separate service containers may sit outside it. Build and shard samples alone
do not qualify additional capacity or establish the cause of an OOM. See the
[kernel cgroup v2 interface](https://docs.kernel.org/admin-guide/cgroup-v2.html)
for memory accounting semantics.

## Image builds

The selected staging source has one `v3_images-stg.yml` workflow with 16
targets, including the backend migrator and the two MCP images. Its `plan` job
selects targets at run time from the trusted inventory in
`.github/scripts/staging-image-targets.cjs`, and the matrix builds one
`build-arm-<target>` job per selected target. They push images to ghcr.io
through those `-arm` jobs. The two MCP images also publish AMD64 variants
through `build-amd-<target>` jobs, but those repositories are not
staging-chart runtime inputs and are excluded from the release receipt. The
terminal `build-images-status` job owns the required context, so the former
`Build Fallback` reporter is no longer needed: a run that selects nothing
still reports a validated no-change result.

- **stg**: push to `v3`/`v3*` or PR touching the app's paths. Every metadata block retains branch and pull-request tags and adds the full source commit SHA. Pull requests build without pushing. On push, `.github/scripts/stg-image-publish-guard.sh` checks the full-SHA tag after registry login. A missing tag permits the existing build to push all tags once; an existing tag records its canonical digest and skips the build, so a rerun cannot overwrite the SHA tag or move the floating branch tag backward. An uncertain registry response fails closed. Both Trivy-scanned images expose that recorded digest as the build job output, so a run that reuses an existing tag still scans the exact image it will promote and publishes its own receipt.
- **prd**: tags `v*.*.*` only.

Active `-arm` jobs build same-repository pull requests from a shared BuildKit
registry cache (`<image>-arm:buildcache` in ghcr.io, exported with `mode=max`),
while push publications stay fully uncached. Fork and other cross-repository
pull requests keep the uncached build path, and the push-gated registry login
jobs extend that login to same-repo PRs only for cache reads and writes. The
native ARM64 `-arm` jobs no longer install QEMU; the disabled `-amd` jobs
retain theirs. The two MCP staging workflows keep their active \`build-amd\`
jobs (validated as non-runtime publishers by the release receipt) and follow
the same cache contract with an \`-amd:buildcache\` registry cache.

Build context is the repo root with `file: apps/<app>/Dockerfile` — Dockerfile changes must keep monorepo-root context assumptions.

The five Next images (auth, chat, control, manage, PWA) consume Next's `.next/standalone` output. Auth and chat production builds use Turbopack. Control, manage, and PWA production builds explicitly use Webpack while `@ducanh2912/next-pwa` remains responsible for `sw.js`, Workbox chunks, and the custom worker bundle copied by their Dockerfiles. Before publishing a framework upgrade, run the mixed production build, inspect those artifacts, smoke the standalone server paths, and require the ARM image jobs. These are **config-derived** contracts until the corresponding command and CI check is recorded for the release SHA.

The same five images receive browser GrowthBook configuration at build time.
Staging workflows use the repository variables
`NEXT_PUBLIC_GROWTHBOOK_API_HOST_STG` and
`NEXT_PUBLIC_GROWTHBOOK_CLIENT_KEY_STG`; production workflows use the matching
`_PRD` names. These values are deliberately GitHub Actions variables rather than
secrets because every `NEXT_PUBLIC_*` value is embedded in public browser
assets. The Dockerfiles declare and export matching build arguments before the
Next build. See [Feature Flags](./feature-flags.md) for the complete runtime and
operator contract.

The consolidated staging workflow forwards that configuration through the
`build-args` list of its `build` job, which covers every web target. Those
five Dockerfiles are the only ones that declare the arguments, so a target
that bundles none of them ignores the list instead of failing. Each declares
`NEXT_PUBLIC_ENV=production` as its default, which is why the workflow passes
`NEXT_PUBLIC_ENV=staging` explicitly. The same list carries
`NEXT_PUBLIC_ELEARNING_EMBED_ORIGINS`
(`vars.NEXT_PUBLIC_ELEARNING_EMBED_ORIGINS_STG`), the exact-origin allowlist
the chat image applies to eLearning chat contexts. An argument that never
reaches the build fails without a build error or a failed check: the chat
image then treats every context message as untrusted and answers without page
context. After changing the list, confirm the arguments in the
`build-arm-chat` job log and the expected origin in its served bundle.

The Manage assistant target is also build-time browser configuration.
`apps/frontend-manage/.env.stg` and `.env.prd` both map
`NEXT_PUBLIC_CHAT_URL` from their environment-specific `APP_ORIGIN_CHAT`.
`apps/frontend-manage/Dockerfile` checks that exact mapping after the STG or PRD
workflow has installed its file as `.env.production`; an image build fails
instead of producing a Manage bundle that silently hides the assistant
launcher.

### Dependency overrides

The `overrides` block of `pnpm-workspace.yaml` decides which patched
transitive releases the scanned images carry, so every entry there has to stay
load-bearing against the locked graph: some dependency range still resolves
below the patched release, or the line is pinned for lockstep or consolidation.
An entry whose selector no longer matches any resolved version buys nothing and
keeps rewriting importer specifiers — `verifyDepsBeforeRun: error` compares
those strings against the manifests, so that drift, not the pin itself, is what
fails an install in the Docker builders and the dev launcher. Audit, add, drop,
and repair entries with
[.agents/skills/klicker-dependency-overrides/SKILL.md](../.agents/skills/klicker-dependency-overrides/SKILL.md);
the 2026-09-19 audit of that block dropped 17 stale image-scan lifts that
resolved at or above their patched release without the pin.

## Release flow

Version bumps are **local and manual** via standard-version: `pnpm run release[:alpha|:beta|:rc]` bumps the root plus ~20 package.jsons (`.versionrc.js`), writes the changelog, commits, and tags. Pushing the tag triggers the prd image builds; strict `vX.Y.Z` tags additionally create a GitHub Release (`release.yml`) — alpha tags build prd images without a Release. The Helm `Chart.yaml` auto-bump is commented out in `.versionrc.js`, which is why the chart version drifts.

**When bumping prd image tags** in `deploy/env-uzh-prd/values.yaml`: if the new tag is the first release whose CI built `backend-docker-migrator-arm`, set `migrator.enabled: true` in the same commit — that is what switches prd from manual migrations to the automatic hook. Conversely, rolling prd back to a tag from before this feature requires setting it to `false` again, or the hook fails on a missing image and blocks the sync.

## Deploy parity across `v3` and `v3-ai`

**Production renders `deploy/` from one branch and runs images built from the
other.** ArgoCD `app-klicker` tracks `rev=v3` with
`path=deploy/charts/klicker-uzh-v3` and the value file
`deploy/env-uzh-prd/values.yaml`, while the production images are tagged on
`v3-ai` (`v*.*.*` tag pushes). A `deploy/` change that exists on only one
branch therefore ships a release whose images never met those manifests: the
lecturer and student MCP servers stayed out of production although their images
were published, and a later promotion reverted `v3`'s `FASTMCP_STATELESS` fix,
which `v3-ai` never carried.

`check.yml` runs `.github/scripts/deploy-parity.cjs` on pushes to `v3` and on
pull requests whose base is `v3`. It compares the candidate revision with
`origin/v3-ai` and names every path under `deploy/` that differs. A push to `v3`
is an authoritative check of the branch itself and must match.

A pull request is responsible only for the `deploy/` paths it edits: it passes
its base revision, so a change that leaves `deploy/` untouched reports an
already divergent pair of branches as a warning instead of failing work that
cannot influence it. A pull request that does edit `deploy/` is blocked until
the two revisions match: promote the `v3-ai` revision to `v3`, or backport the
`v3` change to `v3-ai` first. Keep them aligned, because any merge into `v3`
while they diverge can ship production a chart that the tagged images never met.

Image `tag:` and `pullPolicy:` lines in `deploy/env-<environment>/values.yaml`
are excluded: the environment's image reference is owned by the branch that
renders the environment, which is `v3` for production, so a tag roll or a
pull-policy change is not a divergence there. The rest of the environment file
must still match, so a promotion or a `v3` integration merge cannot drop keys.
Repointing production at `v3-ai` would invalidate that exclusion, because stale
pins in `v3-ai` would then reach production. When `v3-ai` is retired
([ADR-0007](./adr/0007-reintegrate-v3-ai-behind-feature-flags.md)), the gate
reports itself as not applicable and can be removed with the branch.

## Doc Query scope-token ownership on `v3-ai`

**`v3-ai` owns the KB-transport signer in a package, while `v3` still carries
an app-local copy of the same module.** The chat transport signs a fresh ES256
scope token for every Doc Query call. On `v3-ai` that signer lives in
`packages/doc-query-client`, and
`apps/chat/src/lib/server/docQueryScopeToken.ts` only re-exports it from there.
`v3` has no such package, so the same module on that branch holds the
implementation itself. Both branches import it by path through
`apps/chat/src/services/mcpClients.ts`, so the module resolves either way and
nothing in the build reports the difference.

That split survives only while nothing edits the `v3` copy. Integration flows
`v3` → `v3-ai`, so a later `v3` change to that module merges cleanly into
`v3-ai`, with no conflict to review, and silently restores the app-local
signer. The package keeps its tests and stops being used, so a package-side fix
no longer reaches the transport.

`check.yml` runs `.github/scripts/doc-query-token-ownership.cjs` on pushes to
`v3-ai` and on pull requests whose base is `v3-ai`. It fails a candidate that
edits `apps/chat/src/lib/server/docQueryScopeToken.ts` or
`packages/doc-query-client` and leaves the module without the package
re-export; a candidate that edits neither reports the state it inherited as a
warning instead, like the deploy parity gate. The remedy is always the same:
change `packages/doc-query-client/src/docQueryScopeToken.ts` and keep the chat
module as the re-export. Bringing the package onto `v3` and making both
branches re-export it would remove the divergence this gate watches for.

## Deployment values (facts, not procedures)

- **stg** (`*.klicker.stg.df-app.ch`): the `STG_SOURCE_BRANCH` repository variable selects the supported `v3*` branch that publishes staging candidates; read the current value with `gh variable get STG_SOURCE_BRANCH`. The release-ref design makes ArgoCD track `stg-release` and inject its resolved full commit SHA as the first-party image tag. Automatic promotion is active, so the selected source advances staging on every qualified candidate — see [Staging promotion](#staging-promotion) below.
- **prd** (`*.klicker.uzh.ch`): pinned version tags and `replicaCount: 2` for web/API services. Production stays on `v3`, receives no `global.imageTag` parameter, and keeps the existing release-tag flow.
- **Secrets are external**: deployments reference `envFrom.secretRef` names, but the chart defines no `Secret` manifests — provision them out-of-band with matching names. GrowthBook-ready Node workloads reference the optional shared `<rendered-chart-fullname>-secret-growthbook`, which supplies only `GROWTHBOOK_API_HOST` and the server SDK `GROWTHBOOK_CLIENT_KEY`; `GROWTHBOOK_ENV` comes from the global ConfigMap. The primary GraphQL backend separately retains the optional `<rendered-chart-fullname>-secret-growthbook-management` reference for `GROWTHBOOK_MANAGEMENT_API_URL` and `GROWTHBOOK_MANAGEMENT_API_KEY`. Beta preferences are stored in the application database, so enrollment does not use that management connection or a saved-group identifier. Optional references preserve startup before provisioning. Do not place the write-capable management key in the shared evaluator Secret.
- **Hatchet endpoint pair**: `hatchet.client.apiUrl` in the environment values renders `HATCHET_API_URL`, while the external secret supplies `HATCHET_CLIENT_HOST_PORT`. They must resolve to the same Hatchet installation; worker health alone does not validate programmatic schedule creation over the HTTP API. Staging uses `app-hatchet-svc-api.stg-hatchet-svc.svc.cluster.local:8080`, and production uses `app-hatchet-svc-api.prd-hatchet-svc.svc.cluster.local:8080` (see [Async & Workers](./async-and-workers.md)).
- **Hatchet general-worker resources**: staging and production set a `2Gi` memory limit on the general worker because it executes course duplication. The response-processor deployments retain their lower, independent limits.
- **Assessment chat deployment**: `chatAssessment` renders a separate `chat-assessment` Deployment, Service, Ingress and PodDisruptionBudget that run the regular `chat` image and tag with `CHAT_ASSESSMENT_MODE=true`. It loads `config-global`, `config-chat`, then the small `config-chat-assessment` overlay (mode flag, `CHAT_PUBLIC_PWA_URL` from `appOrigins.assessmentPwa`, `CHAT_PUBLIC_URL` from `appOrigins.assessmentChat`), then `secret-chat` and the optional GrowthBook secret. Rendering fails when either origin is unset, because the chat would otherwise fall back to the regular PWA and chat hosts. Pods carry the Deployment checksum for both ConfigMaps and pin to the `klickerasm=reserved` nodes through values. The block is disabled in the chart defaults and enabled in the staging and production values, both with three replicas, a 200m CPU request and a 1-core limit, so a staging load test measures what an exam gets. Production renders `deploy/` from `v3`, so the production block takes effect only with the `v3` change that pins `chat.image.tag` to a release whose image contains the assessment mode (an older tag serves a regular chat on the exam host). `util/check-klicker-replica-ownership.mjs` asserts both Deployment counts, the envFrom order and the overlay contents for staging and production. The exam host needs its own DNS and TLS, requested outside this repository.
- **Hatchet worker runtime contract**: the base chart and both environment overlays render separate per-pod identities and slot budgets for the general, regular-response, and assessment workers. General, regular-response, and assessment workers expose named ports 8001, 8002, and 8003 respectively, plus `/healthz` liveness, `/readyz` readiness, and a 90-second termination grace period (`deploy/charts/klicker-uzh-v3/templates/deployment-hatchet-workers.yaml`). This is desired-state evidence; it does not prove a deployed or live worker. See [Async & Workers](./async-and-workers.md#worker-runtime-contract).
- **Hatchet worker disruption budgets**: staging sets `minAvailable: 0` for all three singleton worker Deployments so voluntary node drains can proceed, while production keeps one general worker and two workers in each response-processing mode available. The base chart defaults each worker budget to one. The render gate verifies these worker-only values and that the assessment backend keeps its independent floor of two.
- **Rollout strategy**: use `RollingUpdate` in prd values; `Recreate` can leave a service with zero endpoints during slow image pulls (PDBs don't protect against Deployment-driven scale-downs). `maxUnavailable: 0` only for singletons.
- **Topology spread contract**: production values define zone + hostname `topologySpreadConstraints` for seven workloads — the three Hatchet workers, the assessment frontend and backend, and the two MCP servers. The chart renders the value at each pod spec only when non-empty (chart defaults are `[]` and render nothing), and every constraint selector must match the workload's own `app.kubernetes.io/component` pod label — the assessment frontend selects `frontend-assessment`, not `frontend-pwa-assessment`. The required `check` workflow runs `node --test deploy/scripts/verify-topology-spread.test.mjs` and `node deploy/scripts/verify-topology-spread.mjs`: the script lints and renders the chart with defaults, staging values, and production values, requires exactly one zone and one hostname constraint for each of the seven workloads with `maxSkew: 1` and `whenUnsatisfiable: ScheduleAnyway`, requires every selector to match the workload's pod label, requires the default render to contain no spread field at all, and rejects constraints on any workload outside that contract. Staging values have their own contract: only the PWA burst tier (`frontendPWA.burst.topologySpreadConstraints`) spreads there, with the same zone + hostname shape, and its selectors must also name `klicker.uzh.ch/tier: burst` so baseline PWA pods do not count toward the skew. It also compares the contract's values paths with the production values in both directions, so a workload cannot leave the assertions unnoticed by deleting its contract entry. The MCP pair already rendered its constraints before these template additions, so the contract pins them instead of relaxing them. The check is not part of `check:all`, which must run in any working copy, because the Helm CLI is not part of the dev container; the hosted runner provides it. A passing render is still source-level proof — live spread behavior must be confirmed against the synced cluster.
- `deploy/compose*` are v2-era self-hoster examples; `deploy/scripts/rollout.sh` is a legacy manual `kubectl rollout restart`.
- **KB graph builds couple two values**: `hatchet.kbGraph.workflowName` and `backendGraphql.knowledgeGraph.host` must be set together, or the chart stops at render time with an explicit `fail`.
- **KB graph token ordering**: the general worker's external secret must already carry `KB_GRAPH_HATCHET_CLIENT_TOKEN` before `hatchet.kbGraph.workflowName` is set. The token alone does not arm the worker's startup gate (so a secret rollout cannot stop unrelated jobs), but once any chart-owned `KB_GRAPH_*` value is present the token is required and startup fails without it.
- **KB ingestion staging contract is rendered explicitly**: `pnpm run check:kb-ingestion-stg` renders the STG backend and worker ConfigMaps and requires this layer's exact state: the cluster-local ingestion and source-gateway endpoints on the general worker, no ingestion or graph kill-switch key in either ConfigMap, response-processor isolation, and no ingestion secret keys in ConfigMaps. Whether an actor may start new ingestion or graph work is an `ai-beta` GrowthBook decision rather than a values key — see [Feature Flags](./feature-flags.md#knowledge-base-admission-controls).

### Replica ownership

Every rendered Deployment has exactly one replica owner. A static Deployment
sets `spec.replicas` from its Git-owned `replicaCount`. An autoscaled Deployment
leaves `spec.replicas` out and is targeted by exactly one HPA or KEDA scaler. A
Deployment must never combine the two ownership models or have more than one
scaler target.

Only PWA, Manage, and GraphQL may declare an `autoscaling` stanza. Their current
HPA templates scale on CPU utilization only; memory utilization is intentionally
excluded because retained Node.js heap can keep that metric elevated after load
subsides. Every other workload is statically owned and must not declare an
unused autoscaling stanza.

LTI is intentionally static in the chart base and both environment overlays:
the base keeps `replicaCount: 2`, staging sets `replicaCount: 1`, and production
sets `replicaCount: 2`. No LTI scaler or LTI autoscaling stanza is rendered.

When external ArgoCD desired-state configuration permits replica differences
for an active autoscaler, the exception must name the exact scaler target and
the exact `/spec/replicas` field. W1 does not add or change an ArgoCD ignore
rule, and static LTI has no replica ignore. ArgoCD `Healthy` describes resource
health; it does not mean the application is `Synced`. Check application sync
status and resource-level drift separately.

Run `pnpm run check:klicker-replica-ownership` as the focused chart gate when
values or replica-owner templates change. The command renders base, staging,
production, and a synthetic all-three-HPA configuration. CI provisions Helm in
the shared codebase workflow. It runs the same gate for pushes to `v3` and
`v3*`, and when a pull request is opened, synchronized, or reopened. The gate
also rejects unsupported autoscaling stanzas in the base, staging, and
production values files.

### PWA spot burst tier

With `frontendPWA.burst.enabled`, a `-frontend-pwa-burst` Deployment runs on
`asyncspot` nodes and its HPA owns its replicas; the baseline keeps static
replicas on regular nodes, and the Service selects both. Each tier has its own
disruption budget, so a Pod always matches exactly one.

The Klicker Applications use Argo CD's `RespectIgnoreDifferences=true` sync
option for the burst replica exception. Before applying, Argo merges every
existing object's live state into the desired manifest, so an in-place change
to a list-valued field such as a label selector may never apply. A resource
that stays `OutOfSync` after a successful sync is the symptom. The chart
therefore gives the baseline PWA budget its own name while the burst tier is
enabled, and a future selector change needs the same approach.

Import `deploy/dashboards/klicker-pwa-burst.json` into Grafana to watch both
tiers, the burst HPA, Pending burst Pods, `asyncspot` headroom and the other
workloads on that pool. Kube-state-metrics exports no node labels, so the
dashboard selects spot nodes by their `aks-asyncspot-` name prefix.

### PWA spot burst tier

With `frontendPWA.burst.enabled`, a `-frontend-pwa-burst` Deployment runs on
`asyncspot` nodes and its HPA owns its replicas; the baseline keeps static
replicas on regular nodes, and the Service selects both. Each tier has its own
disruption budget, so a Pod always matches exactly one.

The Klicker Applications use Argo CD's `RespectIgnoreDifferences=true` sync
option for the burst replica exception. Before applying, Argo merges every
existing object's live state into the desired manifest, so an in-place change
to a list-valued field such as a label selector may never apply. A resource
that stays `OutOfSync` after a successful sync is the symptom. The chart
therefore gives the baseline PWA budget its own name while the burst tier is
enabled, and a future selector change needs the same approach.

Import `deploy/dashboards/klicker-pwa-burst.json` into Grafana to watch both
tiers, the burst HPA, Pending burst Pods, `asyncspot` headroom and the other
workloads on that pool. Kube-state-metrics exports no node labels, so the
dashboard selects spot nodes by their `aks-asyncspot-` name prefix.

### PWA release asset Deployment

Each PWA Pod serves `/_next/static` from its own image, so during a rollout a
page of one release can request assets that a Pod of the other release lacks.
With `frontendPWA.releaseAssets.enabled` (and the same flag under
`assessment.frontendPWA`), the chart adds a `-frontend-pwa-assets` Deployment,
Service and, above one replica, a disruption budget. They run the PWA image
with a distinct component label, so the PWA Service and budgets do not select
them. Ingress sends `/_next/static` (`Prefix`) to the asset Service and
everything else to the PWA Service. The resources carry Argo CD sync wave `-1`,
so the asset Pods are healthy before the PWA Pods change. Staging and
production enable it. In production the assessment asset Pods carry the same
reserved-node affinity and toleration as the assessment frontend.

The PWA Dockerfile accepts the build argument `PREVIOUS_IMAGE`. When set, the
build merges that image's `.next/static` into its own without overwriting any
new file, using the per-release manifests that
`apps/frontend-pwa/scripts/merge-release-assets.mjs` writes to
`.next/static/releases/`. The build keeps its own files plus those of the five
most recent earlier releases, and a content-hashed file shared with a retained
release stays. Staging builds pass the image at the current `stg-release` SHA
(what staging runs); production builds pass the image of the tag pinned in
`deploy/env-uzh-prd/values.yaml`. The chains stay per image, so the PWA and the
assessment never mix. A workflow passes an empty value, and starts a fresh
history, when that image cannot be found. The first build after introduction
adopts an image without manifests as one retained release.
`/_next/static/releases/` holds file lists only, and the asset Pods use its
`index.txt` as their probe.

A rollback deploys an older asset set that lacks the newer release's files, so
pages of the newer release can see 404s until the next forward release. Revert
by rolling forward.

## Deployment migrations

`prisma migrate deploy` runs automatically as an ArgoCD **`PreSync` hook Job** (`deploy/charts/klicker-uzh-v3/templates/job-migrate.yaml`) before each stg and prd rollout. **On prd the hook is enabled** (`migrator.enabled: true`) because the pinned release tags have matching migrator images, so normal prd rollouts apply pending Prisma migrations to the primary GraphQL database before its application Deployments start. The assessment database is covered only if its separate backend Secret targets that same database; otherwise it needs a separately proven migration path. The dedicated `backend-docker-migrator` image (`packages/prisma/Dockerfile`) is CI-built in lockstep with `backend-docker` (`v3_backend-docker-{stg,prd}.yml`). Without a global override, its tag tracks `migrator.image.tag`, then `backendGraphql.image.tag`; on Phase 1 staging, `global.imageTag` takes precedence so the hook and all app workloads use ArgoCD's same resolved commit. Production receives no global override and keeps its pinned release tag. A failed hook aborts the whole sync, so app Deployments in the main wave never start against an unmigrated DB. The hook uses **ArgoCD-native** annotations (`argocd.argoproj.io/hook: PreSync`), not Helm chart hooks — the two must not be mixed, because a single ArgoCD hook annotation makes ArgoCD ignore _all_ Helm-native hooks on the chart. Full details: [Data & Migrations → Deployment migrations](./data-and-migrations.md#deployment-migrations). Manual `pnpm --filter @klicker-uzh/prisma prisma:deploy:prod` remains a break-glass fallback only.

Why this shape (ArgoCD-native hook, dedicated migrator image, manual demoted to break-glass): [ADR-0001](./adr/0001-automate-db-migrations-via-argocd-presync-hook.md).

## Staging promotion

Phase 1 replaces annotation write-back with an immutable-revision promotion
contract. Every selected-source image workflow publishes a full commit-SHA tag
alongside its branch tag. A SHA-shaped tag is still mutable registry metadata,
so the publish-once guard is load-bearing: an existing SHA tag is never rebuilt,
and its canonical registry digest is recorded before the build is skipped.

Input fingerprints can match across unrelated branches, especially after a
squash merge. Before adopting a fingerprint digest, the producer reads its OCI
revision and checks that it equals or is an ancestor of the candidate commit.
A diverged or newer image triggers a build; missing provenance or an unavailable
registry/comparison API fails the job. The promoter independently enforces the
same ancestry rule. Once an invalid adoption has already published a full-SHA
tag, land the producer fix as a new commit to obtain a fresh candidate and tags;
rerunning the old candidate does not repair its immutable publication.

`.github/workflows/deploy-stg-promote.yml` is a trusted default-branch
`workflow_run` controller. It checks out only `github.workflow_sha`, executes
only the promoter script from that checkout, and treats candidate workflow
files, run and job metadata, and registry responses as untrusted data. It does
not check out or execute candidate actions or scripts or consume candidate
caches. It reads bounded JSON evidence artifacts as untrusted data and binds
their identities and suite names to the actual GitHub job results.

For each candidate, the controller validates all of these before considering a
ref update:

- `STG_SOURCE_BRANCH` is a safe supported `v3*` source and the candidate is its
  ancestor.
- The candidate has the exact trusted staging workflow names, paths, push
  triggers, active ARM jobs, runtime image repositories, and backend migrator
  ordering. Intentionally disabled AMD jobs are excluded.
- The code check, secret scan, GraphQL, Playwright, unit, OLAT, translation,
  image-build summary, and SonarCloud analysis jobs all have successful push
  runs for the exact candidate SHA, repository, and selected branch. The Sonar
  job only succeeds once the awaited quality gate passes, so a green workflow
  that hid a failed gate cannot qualify a candidate. The newest matching run and
  its current attempt are required; duplicate terminal jobs fail validation.
  Candidate pushes run GraphQL, unit, OLAT, both translation smoke jobs, and
  all eight Playwright shards. PR-only no-change selections cannot qualify a
  staging candidate. Missing or still-running evidence is retried for a bounded
  interval. Skipped, failed, cancelled, or mismatched evidence fails
  immediately, while a required workflow that is still running when the
  interval closes defers with a named reason: the controller wakes again when
  that workflow completes, so an unfinished gate is not reported as a failure
  it never proved.
- Every expected runtime repository exposes the full candidate SHA tag with a
  complete digest. Each accepted OCI or Docker manifest response must be
  redirect-free, complete, and have raw body bytes whose SHA-256 equals its
  validated `Docker-Content-Digest` header. The controller reads the registry
  inventory twice and fails if any digest is absent or changes during
  collection.
- Every image that publishes a scan is covered by that run: the scan job
  succeeded, and a receipt names the same source revision, run, attempt, image
  repository, and digest the controller is about to promote. A rebuild after
  the scan therefore cannot be promoted as the scanned artifact.

At activation, staging ArgoCD will track `stg-release`. ArgoCD resolves that ref
to an exact commit, then the external Application passes `$ARGOCD_APP_REVISION` to Helm as
`global.imageTag` with `forceString: true`. The chart applies that tag to all enabled
first-party images, including the PreSync migrator. The values file therefore
does not need a promotion commit or pull request. The retained rollout
annotations and old promotion credential are stability-window rollback aids,
not the new revision source.

The sorted evidence becomes a canonical JSON receipt with the controller run and source SHA,
source and candidate revisions, workflow/run/job identities, registry tags and
digests, retry history, ref decision, update result, post-push verification
state, and previous/applied release revisions. Its SHA-256 checksum is written
beside the receipt, and both are uploaded as a workflow artifact; the job
summary records the same checksum and run identity. A successful Git push is
followed by bounded ref readback retries. If readback remains unavailable or
reports another ref, the controller writes the receipt and checksum with
`uncertain` or `mismatch` verification before failing the run.

`refs/heads/stg-release` is the only write target. An explicit expected-old
lease provides the remote compare-and-swap after the controller has proved the
candidate is a fast-forward. Initial creation and fast-forward are the only
accepted updates; equal and stale candidates are no-ops, while divergence and
any concurrent ref movement fail. Candidate-SHA concurrency serializes
duplicate evaluation of one commit without suppressing a different, possibly
newer candidate.

Keep the evidence layers separate:

- the ArgoCD resolved revision proves which Git commit supplied the image tag;
- the controller's canonical registry digest receipt proves what each mutable
  SHA tag resolved to before promotion;
- each deployed container's `imageID` must match its receipt digest after sync;
- successful sync, successful migration, workload health, and user acceptance
  remain independent checks.

Operational notes:

- Set `STG_SOURCE_BRANCH` to the active supported `v3*` source. There is no default; missing selection fails validation. The promoter requires
  that explicit input and does not query repository variables itself. Promotion
  fails closed unless the branch has the exact trusted publisher inventory and
  full-SHA tags.
- GitHub evaluates `workflow_run` from the default branch. A correction on a
  selected-source branch does not change the privileged controller. Candidate
  source may contain an identical mirror for manual diagnostics, but the
  automatic run executes only the default-branch revision.
- `STG_RELEASE_PROMOTION_ENABLED=true` is the live setting that lets the
  controller write automatically; set it absent or `false` to pause automatic
  promotion while leaving the manual path intact. A
  manual dispatch defaults to dry-run; a write requires `dry_run=false` and the
  exact input `confirm_ref_update=stg-release`, plus `expected_release_sha` and
  `expected_controller_sha` copied from the reviewed dry-run receipt. A changed
  release or controller rejects the apply. For initial creation only, use
  `expected_release_sha=absent` and require the release still be absent. Initial ref creation,
  repository-variable changes, and activation remain separate operations.
- Before activation, prove every full-SHA image and retain the receipt, create
  `stg-release` through the confirmed manual path, then update only the private
  staging ArgoCD Application to track that ref and pass
  `global.imageTag=$ARGOCD_APP_REVISION` as a forced string. Preview, apply,
  runtime health, and acceptance remain separate evidence and approvals.
- API and Git fetch reads use `GITHUB_TOKEN` with `actions: read` and
  `contents: read`. Only the lease-protected Git push uses the existing
  `STG_PROMOTE_TOKEN`. Its credential must have repository contents write and
  permission to write workflow files; the job token cannot provide the latter.
  Confirm the existing credential's scope before activation. Missing write
  credentials fail before Git runs, without falling back to the job token.
  Dry-runs, disabled runs, and equal/stale no-ops require no write credential.
  No pull-request permission, source-branch bypass actor, auto-merge setting,
  or squash-title behavior is part of the new path.
- Unlike `GITHUB_TOKEN`, a separate promotion credential can trigger workflows
  on ref updates. Check the candidate's push/create filters and default-branch
  downstream controllers before activation; a release-ref write must not
  rebuild staging images. The publishers accept `v3`/`v3*`, not `stg-release`.

The static contract test at
`.github/scripts/stg-release-ref-promotion.test.cjs` derives the consolidated
workflow's target, guard, and repository/job contract from the trusted
inventory, checks the promoter trigger list, and verifies chart image override
and fallback behavior through source checks and Helm renders.

The superseded annotation mechanism and its incident context remain in
[ADR-0003](./adr/0003-promote-stg-via-release-annotation-write-back.md).
Production is unchanged: it stays on `v3`, receives no global image parameter,
and promotes by hand-editing pinned tags in `deploy/env-uzh-prd/values.yaml`.
