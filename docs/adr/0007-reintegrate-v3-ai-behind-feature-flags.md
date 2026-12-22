---
type: Decision Record
title: 'Reintegrate `v3-ai` into `v3` behind feature flags, after VK2'
description: Plan to merge v3-ai back into v3 with every new surface switched off by default.
---

# 7. Reintegrate `v3-ai` into `v3` behind feature flags, after VK2

- **Status:** Accepted — 2026-08-16

## Key points

- `v3-ai` is to be merged back into `v3`, with every new feature behind a flag that is off by default. Afterwards `v3-ai` is retired.
- **This has not happened yet.** As of December 2026, `v3-ai` is the main production branch: features target it and production images are built from it ([ADR 0051](./0051-ai-releases-tag-v3-ai-with-deploy-parity.md)).
- Enabling a feature is a separate decision with its own test, not a result of the merge.
- The dates, branch distances and pull requests below describe August 2026.

## Context

In August 2026, `v3-ai` contained finished features that did not exist on `v3`: the student MCP server (PR #5090), the lecturer MCP server and assistant (PR #5109), and guest access to chat through LTI (PR #5083). At the same time, `v3` had moved ahead with Next.js 16, React 19 and the removal of Cypress.

Every week made the merge harder. But an immediate merge would have brought new AI features into `v3` two weeks before VK2 (31 August to 4 September 2026), the first full test of the new infrastructure. Shipping them switched off needed feature flags, which existed only as drafts (PR #5322 and PR #5323).

## Decision

Merge after VK2, in this order:

1. Bring the feature flags to `v3` first. The lecturer assistant, the MCP servers and learning analytics all depend on them.
2. Merge `v3` into `v3-ai` and stabilize there.
3. Test the assistant and both MCP servers on that branch.
4. Merge `v3-ai` into `v3` with every new feature **off by default**.
5. Retire `v3-ai` when nothing targets it any more. Work on knowledge bases (PR #5174) goes to the repository that owns it under [ADR 0006](./0006-public-catalyst-capability-floor.md).

## Considered options

- **Merge before VK2:** rejected. It would add many untested combinations at the moment of the first real student load.
- **Drop `v3-ai` and rebuild:** rejected. The features were finished and reviewed.
- **Keep `v3-ai` as a permanent second line:** rejected at the time, because it had no owner, no release process and no equal CI. Releases from `v3-ai` have since received a documented process ([ADR 0051](./0051-ai-releases-tag-v3-ai-with-deploy-parity.md)).

## Consequences

- VK2 tested only the student chat, without the assistant and MCP servers.
- The difficult part of the merge happens on `v3-ai`, and `v3` stays releasable.
- A feature that is switched off is in production without real use. Test it before you switch it on.
