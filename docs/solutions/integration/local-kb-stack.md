---
type: Solution
title: 'Local knowledge-base stack'
description: Commands, safety rules and limits of the isolated local ingestion and retrieval stack, and what each check proves.
module: local-kb
date: 2026-09-08
problem_type: workflow
severity: medium
tags:
  - knowledge-base
  - ingestion
  - local-development
---

# Local knowledge-base stack

## Key points

- The normal local stack does not ingest documents. `util/local-kb-stack.mjs` starts the external services in isolation.
- By default it makes no real model calls. With OpenRouter, use only public or synthetic content.
- `setup` runs once in a fresh checkout. `stop` keeps the data, and `resume` continues.
- Only an upload that becomes `READY` and is cited in Chat proves that the whole path works.
- A resource that stays `QUEUED` without an operation ID usually means that the general worker is not running.

## Details

**A healthy ingestion API does not mean that knowledge bases work locally.** The devrouter `full` profile starts Klicker, not the external services for scraping, ingestion, document processing and retrieval. `util/local-kb-stack.mjs` runs those services through their own launchers. It worked end to end once, and it is not yet a qualified one-command setup.

## Commands

The input is a JSON file that matches `resolveIsolatedConfig` in `util/local-kb/isolated-config.mjs`. It names clean provider checkouts with full revisions, separate ports and fixed image digests.

```bash
node util/local-kb-stack.mjs plan   --config <absolute-input.json>   # prints, runs nothing, exits 2
node util/local-kb-stack.mjs status --config <absolute-input.json>   # without a candidate: checks sources only
node util/local-kb-stack.mjs setup  --config <absolute-input.json> --candidate <full-sha>
node util/local-kb-stack.mjs start  --config <absolute-input.json> --candidate <full-sha>
node util/local-kb-stack.mjs stop   --config <absolute-input.json> --candidate <full-sha>
node util/local-kb-stack.mjs resume --config <absolute-input.json> --candidate <full-sha>
```

`setup`, `start`, `stop` and `resume` change local state and need approval.

- **Setup** runs once, in a fresh detached checkout. It refuses existing state. Install the providers' locked dependencies first; it accepts an ignored `.venv/` and rejects any other untracked file, including `.env`.
- **Start** never runs setup, migrations or seeds.
- **Resume** needs a completed stop. A failed attempt stays visible and is never repeated silently.
- **Stop** ends the providers in reverse order and keeps their data.

Run the script without arguments to see the recovery commands `continue-setup` and `continue-start`. Each one covers a single, verified failure and keeps the earlier records. Inspect the recorded failure first: a missing record does not prove that nothing happened. If `.local-kb/state` has open permissions, set only those verified directories to `0700`.

## Real models

By default the stack receives no upstream credentials. The mode belongs to the prepared state and cannot be changed later.

| `aiUpstream`      | Effect                                                                                                                                                          |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| omitted           | No real model or embedding calls                                                                                                                                |
| `"openrouter"`    | Content goes to OpenRouter and costs money. Use public or synthetic content only.                                                                               |
| `kind: "guarded"` | All calls go through a separately run spend guard on `port`, with the models in `chatModels`. Each resource is limited to one embedding request of four chunks. |

With an upstream, wrap `setup`, `start` and `resume` in the operator. `status` and `stop` do not need it:

```bash
rs-infisical-operator --profile <approved-profile> run \
  --map OPENROUTER_API_KEY=UPSTREAM_OPENAI_API_KEY -- \
  env UPSTREAM_OPENAI_BASE_URL=https://openrouter.ai/api/v1 \
  node util/local-kb-stack.mjs setup --config <absolute-input.json> --candidate <full-sha>
```

Only LiteLLM may receive the key. After a devrouter upgrade, check that with a dummy value in the environment, the generated files and the logs before you use a real key. The limits in guarded mode are not a budget. The guard must enforce that.

## What the checks prove

- `status` proves that endpoints answer and that the revisions match. `aiQualified` stays `false`.
- A processor counts as ready only when it reports `worker_registration: ready`.
- Only a real upload that becomes `READY` and is cited in a Chat answer proves the whole path. Graphs, generated questions and image descriptions need their own proof.

## Defects from the first complete run

- **A resource stays `QUEUED` without an operation ID or an error:** the general worker is not running. It registers the ingestion workflows. The stack therefore uses the `workers` profile.
- **Every Chat turn fails with `503 Required chatbot tools are unavailable`:** the seeded MCP server has no transport secret. The launcher now writes one for exactly that row.
- **The provider callback never arrives:** the callback URL is not reachable from the application container. The monitor polls the provider, so ingestion still completes.

Never reuse an old knowledge-base binding or restart retained workers to test a new stack. For only the ingestion API, see the [devcontainer guide](../../../.devcontainer/README.md#local-kb-ingestion-and-graph-builder).
