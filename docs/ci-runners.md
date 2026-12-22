---
type: Operations
title: Public ARM64 CI Runners
description: Operating the self-hosted public-PR runner pool, the priority lane and the paid WarpBuild overflow.
timestamp: '2026-12-22'
tags:
  - ci
  - operations
---

# Public ARM64 CI Runners

**These runners execute untrusted pull-request code on persistent hosts, so they must never hold secrets, private source or private-network access.** Eight runner processes (`public-pr-arm64-01` to `-08`) run on two hosts and serve only the Playwright build and shards of this public repository. All other checks, planning and required status reporting stay on GitHub-hosted runners. See [CI & Deployment](ci-and-deployment.md#pr-gates) for what each run validates.

A forced fallback exists: `PUBLIC_PR_ARM64_PLAYWRIGHT_FORCE_HOSTED_CANARY_PR` moves one exact PR to hosted execution. Forks, bots, pushes and malformed routing data always use hosted runners.

## Key points

- The runners are for the Playwright jobs of this public repository only. Replace a host that ever held a secret or private data.
- Drain running jobs before you change runner roles or services, and trust only a receipt that ends with `complete`.
- The `ci:priority` label and WarpBuild runs cost money. Neither has a built-in spending limit unless the admission coordinator is used.
- A rerun does not buy another paid attempt. A new head commit does.

## Provisioning and trust

- `util/provision-public-pr-arm64-pool.sh` provisions both hosts from an administrator machine; `util/provision-hetzner-arm64-runner.sh` provisions a single VM into the public or the trusted pool. Create the runner groups first.
- Pool assignment is permanent, because a persistent runner may retain job data. Replace the VM after suspected compromise or after a public host has received a secret or private data. `util/reset-hetzner-arm64-runner-host.sh` is a one-time conversion tool, not compromise recovery.
- The public runner group must allow only `uzh-bf/klicker-uzh` and only `uzh-bf/klicker-uzh/.github/workflows/public-pr-playwright-shards.yml@refs/heads/v3`.

Check or repair that policy from a trusted administrator checkout with a short-lived fine-grained token (organization self-hosted runners read for `--check`, write for `--apply`):

```bash
util/reconcile-public-pr-arm64-runner-group.sh --check
util/reconcile-public-pr-arm64-runner-group.sh --apply
```

## Build and shard roles

Builds need the `playwright-build` label and shards need `playwright-shard`. One runner per physical host carries both labels, which limits memory-heavy builds to one per host. Other active runners get the shard label only, and held runners get neither.

Describe the target in a private JSON map: a root `runners` array covering all eight identities with `id`, `name`, `host`, `state` (`active` or `held`), `roles`, and `priorCustomLabels` exactly as returned by the API. Keep maps and receipts outside the repository.

```bash
util/reconcile-public-pr-arm64-runner-group.sh --check-roles "$PRIVATE_ROLE_MAP"
util/reconcile-public-pr-arm64-runner-group.sh --apply-roles "$PRIVATE_ROLE_MAP" \
  --receipt "$NEW_PRIVATE_RECEIPT"
```

1. Pause public dispatch and drain queued and running jobs. A changed route variable does not reroute jobs that are already planned.
2. Apply with a single operator. Label writes are sequential and not transactional.
3. Trust only a receipt that ends with `complete`. After an interrupted batch, keep dispatch paused and recover from fresh reads.
4. Restore the exact previous dispatch value, then verify that real builds and shards land on both hosts.

## Host service policy

Runner units use `Restart=on-failure` with a start limit of three attempts in ten minutes and `OOMPolicy=stop`. Repeated failures therefore leave a runner stopped instead of looping. Read the unit result and the kernel log before clearing a start limit.

```bash
util/reconcile-public-pr-arm64-pool.sh --check --host-a "$VM_A_IP" --host-b "$VM_B_IP"
util/reconcile-public-pr-arm64-pool.sh --apply --host-a "$VM_A_IP" --host-b "$VM_B_IP"
```

Register both SSH host keys first and pause dispatch before applying. The reconciler preserves each service's active, stopped or disabled state. An enabled service that was stopped still starts on reboot.

## Diagnosing slow or failed runs

- Correlate the job summary's runner name with `journalctl -t actions-runner-telemetry` on that host for the same UTC interval.
- Build and shard artifacts contain `playwright-resources-*.jsonl` samples (ten-second interval, seven-day retention). Counters are cumulative, so compare deltas; a missing metric is `null`, not zero. `cgroupMemory` covers the wrapper's own cgroup and excludes service containers.
- The shared build action caps Turbo at four concurrent tasks. That limits overlapping tasks, not subprocess or container memory. Qualify cold builds before raising it or activating more runners.
- Separate pending time (job created to started) from execution time before changing timeouts or capacity.

## Priority lane

A maintainer can label an open, ready, same-repository PR with `ci:priority` to run its suites on paid WarpBuild runners. The lane is off unless `PRIORITY_CI_ENABLED` is exactly `true`.

Optional limits: `PRIORITY_CI_CANARY_PR`, `PRIORITY_CI_CANARY_HEAD_SHA` and `PRIORITY_CI_CANARY_BASE_SHA` restrict admission to one exact input, `PRIORITY_CI_EXPIRES_AT` ends admission, and `PRIORITY_CI_CANARY_JOB_TIMEOUT_MINUTES` (1 to 15, only with all four others set) caps each paid job.

- The first priority run for a workflow, PR, head and base owns the request, even if it fails. A rerun or a reapplied label does not buy another attempt; a new head does.
- Removing the label or the switch affects future selection only. Submitted jobs continue and are billed.
- The switch is not a spending limit. Several labeled PRs can run paid work at the same time.
- Priority runs execute the envelopes `*-execution.yml` from `v3`. Edit the canonical workflow, then regenerate with `node .github/scripts/priority-ci-workflows.cjs --write`. Removing or renaming an executor on `v3`, or adding a required input, breaks its callers on every open branch.

## WarpBuild overflow for Playwright

An operator can move single public Playwright runs to WarpBuild when the pool is full. Never retry paid work silently.

**Manual tickets.** `PUBLIC_PR_PLAYWRIGHT_WARPBUILD_ADMISSIONS` holds a JSON array of at most three tickets with the string fields `runId`, `runAttempt`, `pullRequestNumber`, `headSha`, `baseSha`, `controlSha` and `expiresAt` (at most four hours ahead). A ticket matches exactly one attempt. An invalid, expired or missing ticket keeps the normal route. A run that is already queued needs a full rerun and a ticket for the next attempt.

**Reserved bursts.** `PUBLIC_PR_PLAYWRIGHT_WARPBUILD_ADMISSION_URL` points to an optional coordinator (`util/warpbuild-admission-server.cjs`) that verifies the GitHub OIDC identity and reserves budget before admitting a run. This repository ships the program without a deployment, TLS or credentials.

```bash
node util/warpbuild-admission-server.cjs init /private/operator/state.sqlite < /private/operator/policy.json
node util/warpbuild-admission-server.cjs billing /private/operator/state.sqlite < /private/operator/billing.json
node util/warpbuild-admission-server.cjs serve /private/operator/state.sqlite /private/operator/config.json
node util/warpbuild-admission-server.cjs reconcile /private/operator/state.sqlite < /private/operator/receipt.json
node util/warpbuild-admission-server.cjs disable /private/operator/state.sqlite
node util/warpbuild-admission-server.cjs status /private/operator/state.sqlite
```

Keep the database on a local filesystem in an owner-only directory. A window lasts at most 24 hours with at most two unreconciled runs. Every reservation stays charged until an operator reconciles it with a complete billing receipt; a failed run or an overrun disables the window. [ADR 0052](adr/0052-private-playwright-admission-reservations.md) explains the design, and the script validates the policy, billing and receipt fields.

Before admitting paid work, approve a finite budget that includes unresolved earlier charges. Keep access details and billing receipts private.
