---
type: Operations
title: Shared OCR Runtime
description: The AI review engine behind /review-draft and /review-stack, its trust model, budgets, diagnostics, pausing and upgrades.
timestamp: '2026-12-22'
tags:
  - ci
  - ai
---

# Shared OCR runtime

**Review policy always comes from the trusted default branch, never from the PR under review.** Both workflows use `pull_request_target` or issue comments, so a change to review rules, the skill or the workflows takes effect only after it merges. Candidate code is read as data and never executed.

The runtime wraps a pinned OpenCodeReview (OCR) binary with KlickerUZH's own controller, provider adapter, advisor tools and publisher. When to request a review is covered in [AI review routing](ci-and-deployment.md#ai-review-routing). [ADR 0055](adr/0055-pinned-ocr-source-runtime.md) explains the distribution model.

## Key points

- Changes to review rules take effect only after they are merged to the default branch.
- `/review-draft` and `/review-stack` publish complete results or nothing. Zero model activity is a failure, never a clean review.
- Findings are advisory. A collaborator records what happened to each one.
- Set `OCR_PROVIDER_PAUSED=true` to stop all model calls.
- A runtime change needs two commits: the runtime with its manifest, and then the new pin.

## Two execution paths

|             | Shared draft action                                                                           | Manual reviews                                                                  |
| ----------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Entry point | `.github/actions/ocr-review`, called by `check-ocr-review.yml` at a pinned full SHA           | `check-ocr-final-review.yml`, triggered by `/review-draft` and `/review-stack`  |
| Purpose     | Advisory draft feedback for adopting repositories. Klicker keeps an inactive reference caller | Klicker's own individual and stack reviews                                      |
| Result      | Validated partial findings may be published                                                   | Complete coverage or nothing; sets `final-ai-review` or `final-ai-stack-review` |
| OCR binary  | Patched for the draft second pass                                                             | Patched for conversation compression                                            |

Main reviews use `z-ai/glm-5.3-flash` through the `moat-flash` profile. Focused questions go to `zai-org/GLM-5.3` through `moat-advisor`. Both run at maximum reasoning, with `CMD_API_KEY`. Profiles, prices, token budgets and deadlines are constants in `.github/scripts/ocr-mistral-adapter.cjs` and the workflow; read them there. The file name predates the current provider.

## Tools and policy

`.github/open-code-review/repository.json` (schema `ocr-repository/v1`) selects context roots, root Markdown contracts, guide pointers and public library IDs. It cannot change models, budgets or activation. The [ocr-reviewer skill](../.agents/skills/ocr-reviewer/SKILL.md) is the portable procedure and must match the pinned release exactly.

- `read_review_context` reads bounded Markdown from `docs/`, `.agents/skills/`, `AGENTS.md` and `CONTEXT.md` at the trusted revision.
- `ask_review_advisor` answers one question with up to three source ranges. Eight attempts are shared across the whole job, and failed attempts count.
- `lookup_library_docs` queries Context7 for allowlisted public libraries, four uncached attempts per run. Context7 stores queries, so a private adopter needs its own policy.

Missing advisor or documentation access never blocks the review. Tool answers are evidence; the main reviewer owns all findings. Provider keys stay in the parent process, and the OCR child gets only a loopback token.

## Manual review lifecycle

- A collaborator with write or admin permission posts the command. Only non-test source is reviewed, plus Playwright specs (`final-review-rules.json`).
- A partial run may resume once within its original token ceiling. Incomplete coverage is never published.
- A clean result sets the status with an evidence digest and posts no comment. The digest binds the exact range, policy, description and, for stacks, the layer topology. Any layer drift resets the stack status.
- For a review with findings, a collaborator records one disposition per finding. A later head that contains only the declared repairs can then be attested without a full rerun:

```html
<!-- final-ai-disposition/v1 {"schema_version":"final-ai-disposition/v1","review_id":"...","root_head":"...","workflow_run_id":123,"entries":[{"finding_id":"...","state":"fixed|follow-up|rejected","reference":"public-safe reference","paths":["path/to/finding"]}]} -->
```

## Pausing and provider outages

Set the repository variable `OCR_PROVIDER_PAUSED` to `true` to stop model calls in new runs; unset it to resume. Invalid values fail closed, and nothing is replayed.

An HTTP 402 marks the provider unavailable for the rest of that run. Draft reviews then report `OCR availability status=unavailable`; manual reviews stay blocking and publish no clean evidence. Rate limits and server errors keep their normal retries.

## Reading diagnostics

Start with the job summary and `gh run view --log`. All records are sanitized: they never contain prompts, source, reasoning or raw provider errors.

| Record                        | Tells you                                                                                            |
| ----------------------------- | ---------------------------------------------------------------------------------------------------- |
| `OCR coverage`                | Selected, completed and failed items with failure classes (`budget`, `provider`, `timeout`, `other`) |
| `OCR cost`, `cost_components` | Estimated USD per stage. Unavailable when a receipt is missing, never assumed to be zero             |
| `OCR upstream_error`          | HTTP status and code of the last provider rejection                                                  |
| `OCR docs`, advisor receipts  | Attempts and fixed failure reasons                                                                   |
| `*.events.jsonl` sidecars     | Per-request usage and response shape                                                                 |

Usage artifacts are kept for seven days. A rejected result JSON is kept for one day; treat it as public and use it only for [offline parser diagnosis](solutions/integration/opencodereview-publisher-rejection-payloads.md).

To compare two finished runs of the same range:

```bash
node util/compare-ocr-runs.mjs FIRST_RUN_ID SECOND_RUN_ID
```

Known traps:

- OCR's token budget counts uncached input plus output and is reactive, so in-flight calls can exceed it.
- `OCR_LLM_TIMEOUT` (seconds, per request) is separate from OCR's `--timeout` (minutes, per task). Without it, requests stop after five minutes.
- Every job that runs the action needs `OCR_NO_UPDATE=1`. Otherwise OCR reinstalls itself in the background and the review can fail on module resolution. `ocr-self-update-guard.test.cjs` enforces this.
- GitHub replaces a custom `details_url` on checks created with `GITHUB_TOKEN`, so verification also accepts the check's own `/runs/<id>` URL.

## Upgrading the pinned action

`.github/open-code-review/runtime-manifest.json` binds every runtime asset by SHA-256. A runtime change and Klicker's caller update normally share one PR:

1. Commit the runtime and its updated manifest.
2. Build the draft executable with `install-patched-ocr.cjs qualify-draft`, set `OCR_TEST_DRAFT_BINARY` to its absolute path, and run `bash util/pin-ocr-runtime.sh` in the clean checkout. The script runs the draft suite, verifies the manifest and writes the runtime commit's SHA into the caller.
3. Commit the pin on the same branch and push both commits. Any later runtime change needs a new runtime commit and a new pin.
4. After the merge, confirm that the pinned commit is still retrievable and that its manifest matches the merged runtime. A squash merge does not change the pin.

Other repositories adopt releases on their own schedule, always by full commit SHA. The caller passes credentials only as action inputs, never as job-level environment variables:

```yaml
uses: OWNER/REPOSITORY/.github/actions/ocr-review@FULL_COMMIT_SHA
with:
  cmd-api-key: ${{ secrets.CMD_API_KEY }}
  context7-api-key: ${{ secrets.CONTEXT7_API_KEY }}
  github-token: ${{ github.token }}
  provider-paused: ${{ vars.OCR_PROVIDER_PAUSED }}
```

Offline tests use synthetic providers and prove contracts only. Before claiming that a release works, observe the next genuine review at its actual policy and runtime identities. Roll back by reverting to the previous action pin, configuration and skill together. GitLab adoption still needs its own qualified controller and publisher.
