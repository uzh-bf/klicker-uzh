# Recover manual reviews after provider throttling

The first useful outcome is a complete synthetic review after a transient HTTP 429 and a checkpoint with a quoted line containing backticks. Incomplete coverage must continue to block publication. Manual individual and stack reviews share the same adapter and finding contract.

## Scope and sequence

1. In `.github/scripts/ocr-mistral-adapter.cjs`, pause new upstream dispatches for the manual review attempt after a 429. Share the pause between workers. Respect Retry-After seconds and HTTP dates, with a 30-second fallback that doubles up to two minutes after further throttling. Admit one probe when the pause ends and restore normal concurrency after recovery. Keep waits cancellable under the existing request and attempt deadlines. Preserve the payment latch, dispatch receipts and SDK retry ownership. Keep automatic drafts, advisor behavior, other providers, token ceilings and the single resume limit unchanged.
2. Teach `.github/scripts/final-ai-review.js` to accept one complete Markdown code span around a motivating line with embedded backticks. Reuse its validator in `.github/scripts/final-ai-stack-review.js`. Preserve the three-line prefix, confidence floors, source ranges, exact reuse and full coverage checks. Reject empty or malformed spans.
3. Extend adjacent tests with synthetic success, sustained throttling, cancellation and invalid findings. Update the CI guide. Follow [ADR 0055](../docs/adr/0055-pinned-ocr-source-runtime.md) by committing the verified adapter and runtime manifest before updating the reference workflow to the immutable commit. Check the pinned assets, review and workflow suites, formatting and staged data. Obtain independent integrated review, then deliver one draft against `v3` and check source CI.

## Verification details

A local reproduction confirmed that two requests could reach the provider within milliseconds of a 429. The independent critique identified missing header handling in the native HTTPS transport, accounting during a pause and duplicate producer guidance. Cover the native transport, start the pause at response headers and count only real dispatches. Charge waiting to the current deadline and exclude it from upstream latency. Concurrent throttles cannot shorten the pause. Increase the fallback once per failed probe. If the probe is cancelled, release its slot for one replacement. Check concurrent recovery, payment refusal and expiry with synthetic time.

Update the individual and topology rules and schema in `.github/open-code-review/` and the stack prompt alongside the parser. Exercise a valid checkpoint through the existing workflow tests for both paths. Check the single-line delimiters in linear time and preserve finding bytes.

## Boundaries

The implementation owner handles routine corrections to the requested hosted review repair. The pause covers concurrent manual code review requests within each attempt. Direct preflight and topology calls still use their existing limits. Keep provider configuration, job duration, publication rules and application code unchanged. No live review request, readiness change, merge, deployment or preview work in this follow-up. If necessary, revert the adapter, manifest, pin and parser changes together. A provider that remains unavailable can still prevent a complete review.

## Progress

Both failures reproduced with synthetic inputs. The adapter now shares a pause between workers, and the validators and instructions agree on quoted lines. A synthetic CLI run recovered after throttling and a partial checkpoint, retained its finding, reused completed files and accounted for both attempts. Malformed findings, incomplete coverage and a second resume remain blocked. The integrated review and draft CI are pending.
