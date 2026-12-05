# Native evaluation of one response example

This opt-in journey exercises a real local Langfuse evaluator and worker through
Klicker, using deterministic model and knowledge-base transports. It is not a
model-quality test and must not reach a paid provider. The browser interacts
only with Klicker. The normal Playwright suite does not run this journey.

## Isolate the lab

- Use a dedicated devrouter worktree with its own **marked disposable test
  database**, Redis and Hatchet. Prepare its normal baseline seed before this
  journey. Do not share the runtime or database with another test. Although
  the launcher receives `--preserve-database`, this spec itself seeds and
  modifies synthetic records, creates tests, and changes the local account's
  usage. The flag prevents global cleanup; it does not make the spec read-only.
- Run disposable Langfuse web and worker containers, here qualified with
  version **4.70.1**, on a dedicated private network. Use a fresh synthetic
  organization and project. Keep their keys outside the checkout, transcripts
  and logs. Do not use a shared or production Langfuse project, model or data.
- The local test endpoints in `fixtures/` contain no provider credentials:
  `target.py` provides the target model and MCP source on app-container
  loopback; `judge.py` is the native evaluator's deterministic model; and
  `proxy.py` allows only the Langfuse requests needed by this test. Restrict
  their network exposure to the disposable lab. The judge emits only synthetic
  marker-presence flags, not prompts or answers.
- Start the judge and proxy as Compose services named `fixture` and `proxy` in
  the same project as `langfuse-web`; the project name must contain `native`.
  Mount the corresponding scripts read-only and run them with Python 3. The
  judge listens on port 8080 and the proxy on 8081. Route the application's
  evaluation base URL to the proxy without exposing it publicly. The worker
  must be able to reach `http://fixture:8080/v1` on the lab network.
- Start `target.py` in a Python sidecar sharing the exact application
  container's network namespace. It binds only `127.0.0.1:18675` and provides
  `/health`, `/stats`, `/mcp`, and `/v1/chat/completions`. The app container
  itself need not contain Python. Restart the sidecar before each run so its
  counters begin at zero. Disable external provider routes and unrelated
  outbound telemetry; preserve the application-to-local-Langfuse path.

For example, after identifying the dedicated app container and preloading the
Python image, run from the repository root in the host shell:

```bash
docker run --detach --name native-example-target \
  --network "container:$KLICKER_NATIVE_EVAL_APP_CONTAINER" \
  --mount "type=bind,src=$PWD/playwright/native-evaluation/fixtures/target.py,dst=/target.py,readonly" \
  python:3.13-alpine python /target.py
```

Use a unique sidecar name if more than one isolated lab exists.

## Configure the native rule

In the synthetic Langfuse project, create an OpenAI-compatible model connection
with provider `synthetic-gateway`, model `synthetic-base`, and base URL
`http://fixture:8080/v1`. Use a synthetic placeholder key, disable default
models and use the chat-completions API rather than the Responses API.

Create an LLM-as-a-judge evaluator with the prompt below, its three variable
mappings, and a categorical output allowing `PASS` and `NEEDS_ATTENTION` with
a short rationale. Set its provider and model to the synthetic connection.

```text
Compare question {{question}}, answer {{answer}}, lecturer reference {{reference}}.
Choose NEEDS_ATTENTION for a material discrepancy.
```

| Variable  | Observation field      |
| --------- | ---------------------- |
| question  | input                  |
| answer    | output                 |
| reference | metadata `$.reference` |

Create an enabled evaluation rule with sampling `1`, **exactly one** assignment
to that evaluator, and both filters: observation name is exactly
`klicker.single-example`, and root observation is true. Record the evaluator
and rule IDs privately for the application's configuration. No dataset, actual
source text or lecturer account in Langfuse is needed.

## Configure Klicker and the test runner

Inject the following into the disposable application processes before starting
them. Chat and GraphQL need the same model registry. The backend and general
worker need the same local baseline job configuration; the Chat endpoint needs
the matching job secret. Only the general worker needs Langfuse evaluation
credentials and IDs.

- `OPENAI_BASE_URL=http://127.0.0.1:18675/v1` and
  `KLICKER_EVAL_GUARD_ORIGIN=http://127.0.0.1:18675` in Chat. The guard rejects
  non-loopback target routes and chatbot-specific model overrides.
- Set `CHAT_MODEL_REGISTRY_JSON` identically in Chat and GraphQL. Keep the
  required `auto` and `gpt-6-luna` entries, make `gpt-6-luna` a BASE fallback,
  and configure both as non-reasoning chat-completions models
  (`usesResponsesApi: false`) routed to the synthetic target. The stock registry
  uses the Responses API and is incompatible with this fixture.
- Set `CHAT_BASELINE_INTERNAL_URL` to the application's internal
  `/api/internal/response-example-baseline` endpoint, and provide the same
  freshly generated `RESPONSE_EXAMPLE_BASELINE_JOB_SECRET` of at least 32
  characters to the caller and Chat.
- Set `RESPONSE_EXAMPLE_EVAL_BASE_URL` to the local proxy and inject the
  synthetic project's `RESPONSE_EXAMPLE_EVAL_PUBLIC_KEY`,
  `RESPONSE_EXAMPLE_EVAL_SECRET_KEY`, `RESPONSE_EXAMPLE_EVAL_EVALUATOR_ID`, and
  `RESPONSE_EXAMPLE_EVAL_RULE_ID` into the general worker.
- For preview capture, generate a separate disposable ES256 key pair. Inject
  `RESPONSE_EXAMPLE_RECEIPT_PRIVATE_KEY` into Chat and the corresponding
  `RESPONSE_EXAMPLE_RECEIPT_PUBLIC_KEY` into GraphQL. Set the same
  `RESPONSE_EXAMPLE_RECEIPT_KID`, `RESPONSE_EXAMPLE_RECEIPT_ISSUER`, and
  `RESPONSE_EXAMPLE_RECEIPT_AUDIENCE` in both. Do not reuse the baseline job
  secret as a signing key. Keep the private key out of the checkout and logs.

For scoped retrieval, set `DOC_QUERY_SCOPED_MCP_SERVER_ID` to the synthetic KB
server row, `DOC_QUERY_SCOPED_MCP_LEGACY_URL` to `http://127.0.0.1:18675/mcp`,
and `DOC_QUERY_SCOPED_MCP_URL` to `http://127.0.0.1:18675/mcp/klicker/kb`.
Configure the scoped token signer with its own disposable key, key ID, issuer
and audience. The fixture checks that the scoped header reaches its endpoint.

For the model registry, the following JSON is a complete synthetic example to
inject as `CHAT_MODEL_REGISTRY_JSON` into both Chat and GraphQL:

```json
[
  {
    "id": "auto",
    "deploymentId": "synthetic-base",
    "name": "Synthetic automatic",
    "fallback": false,
    "supportsReasoning": false,
    "usesResponsesApi": false,
    "maxOutputTokens": 1024,
    "usageClass": "ADVANCED",
    "cost": { "input": 0, "output": 0 }
  },
  {
    "id": "gpt-6-luna",
    "deploymentId": "synthetic-base",
    "name": "Synthetic base",
    "fallback": true,
    "supportsReasoning": false,
    "usesResponsesApi": false,
    "maxOutputTokens": 1024,
    "usageClass": "BASE",
    "cost": { "input": 0.1, "output": 0.5 }
  }
]
```

Set these non-secret values in the host runner's environment:

| Variable                              | Value or source                                                    |
| ------------------------------------- | ------------------------------------------------------------------ |
| `KLICKER_NATIVE_EVALUATION`           | `1`                                                                |
| `KLICKER_NATIVE_EVAL_TRANSPORT_URL`   | `http://127.0.0.1:18675`, as seen inside the application container |
| `KLICKER_NATIVE_EVAL_COMPOSE_PROJECT` | Exact disposable Langfuse Compose project name containing `native` |
| `KLICKER_NATIVE_EVAL_APP_CONTAINER`   | Exact dedicated application container name or ID                   |
| `KLICKER_NATIVE_EVAL_JUDGE_CONTAINER` | Exact `fixture` service container name or ID                       |
| `KLICKER_NATIVE_EVAL_PROXY_CONTAINER` | Exact `proxy` service container name or ID                         |

The test verifies the two Compose service labels and running state before it
stops and restarts the proxy. Confirm the app-container identity separately.
The launcher supplies the workspace URLs, database connection and local
authentication settings; a host shell export does not by itself reconfigure an
already-running application process. The selected profile is reconciled by the
launcher, so keep the lab isolated from other work.

Run from the repository root after the lab is ready:

```bash
node util/run-playwright-host.mjs --ci-runtime --runtime-profile playwright --preserve-database \
  --config=native-evaluation.config.ts --project=chromium
```

## Verify and finish

The test approves one synthetic sourced example and starts a fresh turn. It
checks the target's scoped retrieval and marker flags, the locally saved answer,
native `NEEDS_ATTENTION` result after reload, owner isolation, and one settled
target charge. It then stops the lab proxy and checks that a new answer remains
visible through reload while ordinary participant chat, preview/capture and
example editing continue. After restoring the proxy it reads the native result
without another target dispatch or charge. Inspect the judge fixture's
marker-only records to confirm one actual native judge invocation per delivered
test, and check browser traffic for the actual Langfuse and proxy origins.

An acknowledgement lost after submission is ambiguous: **never resend that
observation**. Read the score for its existing observation identity instead;
duplicate export has been observed to invoke the native judge twice. A failed
rule preflight, before any send, can be retried by the existing worker.

Stop only this lab's fixtures and runtime when finished. Treat disposable
database and Compose-volume removal as separate cleanup actions; do not remove
shared resources. Remove temporary keys and local scratch files only within
their approved scope. A passing deterministic journey proves integration and
outage isolation, not paid model quality or production activation.
