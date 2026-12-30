# Preserve usable advisor replies and source quotations

## Approval summary

The approved outcome is one draft against v3 covering the shared advisor runtime and its immutable caller pin. Some providers end a structured answer with `stop`. The advisor currently rejects that answer before checking the function call. Accept it only when there is exactly one valid `review_advice` call with structured arguments and in-range evidence. Preserve normal `tool_calls` handling and explicit truncation errors. Never convert prose into advice.

When a source line contains a backtick, a short Markdown delimiter can invalidate the entire review. Widen matching outer delimiters only for a single conflicting interior run. Preserve valid quotations and reject ambiguous spans. Use the same repaired content for finding identity, individual and stack reports, and combined stack evidence.

Direct the reviewer to trace the caller and ask one focused question when a consequential assumption could change the verdict. Keep the configured models, maximum reasoning, quotas, accounting, timeouts, retries and publication gates unchanged. Evaluate the candidate separately on frozen public changes without posting reviews or switching providers in CI.

Start each consultation with one trigger, a specific failure and the lines that determine whether it can happen. Check how the on-demand reviewer consumes an empty or unfinished plan. Reuse the draft runner's visible-text safeguard without changing the planning request.

Verify individual and stack reviews offline, qualify the pinned release and confirm the draft's checks. No ready transition, merge or binary publication is part of this change.

## Execution details

The main session owns the shared validator, tests, release and draft. The on-demand code paths and stack topology all consult the same broker. The main reviewer remains responsible for findings. Keep compatibility at that broker boundary and leave the transport's observed finish reason intact.

### Verification portfolio

- Exercise the actual focused advisor with a synthetic provider response. Confirm the current rejection, then prove a single dispatch produces a usable answer without changing the attempt allowance.
- Preserve the rejection of missing or multiple calls, unknown finishes, wrong functions, malformed arguments, invalid evidence and truncated responses. Run individual and stack review contracts, including topology continuation, with provider traffic disabled.
- Extend the existing individual and stack tests with synthetic quotations. Compare repaired and correctly quoted reports, including their metadata, after resume, stack combination and topology review. Check ambiguous spans and both original and expanded size limits.
- Run the stock and patched OCR qualification with synthetic providers. Verify the release manifest, the complete candidate's formatting and the exact caller pin before publishing.
- Exercise a tool-free planning response through the manual review wrapper. Verify that empty or truncated answers cannot supply guidance, complete plans survive and the original dispatch and usage remain accounted for.

### Delivery

1. Extend the broker and finding validators and their existing tests. Document the accepted envelopes in the runtime and CI guides. Update the portable skill and topology guidance and refresh the runtime manifest.
2. Follow [ADR 0055](../docs/adr/0055-pinned-ocr-source-runtime.md). Commit the runtime first, then use the repository pin helper to update the reference workflow in the same draft. Check both commits for matching assets and fetchability. The disabled lifecycle caller stays disabled.
3. Obtain independent integrated review, push normally, open the draft and verify its producing checks. Correct in-scope failures in a focused round and refresh the pin after any further runtime change. Keep the draft open on unresolved failures. Reverting the runtime and pin together restores the prior behavior.

## Progress

The initial compatibility and delimiter changes passed offline review and draft CI. Synthetic planning responses reproduced a separate issue on the manual path. The CLI used reasoning when visible text was empty and accepted partial text on truncation. Verify the shared safeguard and first-question guidance with the complete release, its caller pin and an isolated comparison using the candidate policy. Hosted acceptance requires a subsequent on-demand review.
