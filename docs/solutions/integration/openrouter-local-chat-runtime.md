---
type: Solution
title: 'Start and verify OpenRouter-backed local Chat safely'
description: Inject the upstream key when the workspace starts, prove the complete synthetic Chat path, and tell authentication failures from application failures.
module: chat-devrouter
date: 2026-08-24
problem_type: workflow
severity: medium
tags:
  - openrouter
  - infisical
  - devrouter
  - litellm
  - local-development
  - chat
---

# Start and verify OpenRouter-backed local Chat safely

## Key points

- The key must be injected when the workspace starts. A second `ensure` does not change a running container.
- Use the profile `chat,ai,mcp`, and only synthetic content.
- The path works when the answer contains `KLICKER_LOCAL_MCP_OK` and its source card survives a reload.
- For evaluation without cost, use `chat,mcp` with a local fake upstream.

## Details

LiteLLM reads its upstream URL and key from the container environment. **A repeated `devrouter ensure` does not change the environment of a running container**, so the key must be present when the workspace starts. OpenRouter is an external service: use only seeded or synthetic content.

## Start

The injection command, the required operator and its limits are in [AGENTS.md](../../../AGENTS.md#openrouter-backed-local-chat). Use `--profile chat,ai,mcp`. The `chat` profile alone starts neither LiteLLM nor the MCP fixture.

If LiteLLM already runs, stop the checkout with `devrouter stop <checkout-path>` before you inject the key again.

Check that the key is present without printing it:

```bash
runtime_json="$(devrouter ensure <checkout-path> --profile chat,ai,mcp --json)"
compose_project="$(printf '%s\n' "$runtime_json" | jq -er '.managedRuntime.composeProject')"
litellm_container="$(docker ps \
  --filter "label=com.docker.compose.project=$compose_project" \
  --filter 'label=com.docker.compose.service=litellm' \
  --format '{{.ID}}')"
test -n "$litellm_container"
docker exec "$litellm_container" sh -c 'test -n "$UPSTREAM_OPENAI_API_KEY"'
```

## Verify

Send the synthetic prompt from AGENTS.md with Auto Mode selected. The path works when the tool call completes, the answer contains `KLICKER_LOCAL_MCP_OK`, and the source card is still there after a reload.

This does not prove that linked websites or PDFs are reachable, because the fixture's sources have no public URL. A `200` from a route or an empty thread proves only that the local application runs.

## Failures

| Signature                                                        | Meaning                                                                                                                         |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| The operator reports no valid login                              | Secret authentication is missing. This says nothing about the key or Chat.                                                      |
| Chat API routes return an HTML 404, but the chatbot lookup works | Stale route state. Run the same injected `ensure` again; it repairs the cache once. Then read `/tmp/dev.log`.                   |
| Startup stops on an ownership conflict in the MCP fixture        | The fixture's rows were changed. The repair accepts only its own synthetic owner, course and bindings. Use a fresh environment. |
| Tools are missing after Playwright cleanup                       | The restored bindings are disabled and the chatbot is a draft. Startup success does not mean that tools are active.             |
| `tsc` reports duplicate `PagesPageConfig` in a build after `dev` | Generated types from both modes exist. Stop the dev process and move `.next/dev/types` away before building.                    |
| An edited `.hbs` prompt has no effect                            | Templates are cached. Restart Chat and compare the prompt hash ([details](../workflow/chat-prompt-evaluation-reloads.md)).      |

## Evaluation without paid calls

Use `chat,mcp` and a local fake upstream behind the spend guard. Do not use Auto for this.

- Keep the application's model ID and the provider's deployment ID apart. The guard prices the deployment ID. A prefixed alias also needs `forceReasoning`, because the SDK infers reasoning support from the ID.
- A registry needs its Auto and fallback entries even when the test never selects them.
- A failed upstream call and every SDK retry count against the reserved budget.
- For the judge, set both `num_retries` and `max_fallbacks` to zero. LiteLLM otherwise inherits the SDK's retries. Test the real proxy configuration, because a test of the Router alone misses this.

The evaluation launcher and judge configuration live in `klicker-uzh-catalyst` under `evaluation/`.
