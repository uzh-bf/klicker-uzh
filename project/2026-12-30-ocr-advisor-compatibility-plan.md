# Accept valid advisor tool calls on a normal stop

## Approval summary

The approved outcome is one draft against v3 covering the shared advisor runtime and its immutable caller pin. Some providers end a structured answer with `stop`. The advisor currently rejects that answer before checking the function call. Accept it only when there is exactly one valid `review_advice` call with structured arguments and in-range evidence. Preserve normal `tool_calls` handling and explicit truncation errors. Never convert prose into advice.

Keep model selection, maximum reasoning, quotas, token accounting, timeouts, retries, and publication policy unchanged. A separate comparison of affordable models uses synthetic questions and stays outside the shipped runtime. It cannot authorize a model change.

Verify both individual and stack reviews offline, qualify the pinned release and confirm the draft's checks. No ready transition, merge, provider switch, real PR review replay or binary publication is part of this change.

## Execution details

The main session owns the shared validator, tests, release and draft. The on-demand code paths and stack topology all consult the same broker. The main reviewer remains responsible for findings. Keep compatibility at that broker boundary and leave the transport's observed finish reason intact.

### Verification portfolio

- Exercise the actual focused advisor with a synthetic provider response. Confirm the current rejection, then prove a single dispatch produces a usable answer without changing the attempt allowance.
- Preserve the rejection of missing or multiple calls, unknown finishes, wrong functions, malformed arguments, invalid evidence and truncated responses. Run individual and stack review contracts, including topology continuation, with provider traffic disabled.
- Run the stock and patched OCR qualification with synthetic providers. Verify the release manifest, the complete candidate's formatting and the exact caller pin before publishing.

### Delivery

1. Extend the existing broker tests and update `.github/scripts/ocr-review-tools.cjs`. Document the accepted envelope in `docs/ocr-runtime.md` and refresh the corresponding digest in the runtime manifest. This does not change the portable skill or add a provider.
2. Follow [ADR 0055](../docs/adr/0055-pinned-ocr-source-runtime.md). Commit the runtime first, then use the repository pin helper to update the reference workflow in the same draft. Check both commits for matching assets and fetchability. The disabled lifecycle caller stays disabled.
3. Obtain independent integrated review, push normally, open the draft and verify its producing checks. Correct in-scope failures in a focused round and refresh the pin after any further runtime change. Keep the draft open on unresolved failures. Reverting the runtime and pin together restores the prior behavior.

## Progress

The user approved the compatibility fix and separate model comparison. The planning critique confirmed the shared broker boundary. A synthetic response reproduced the finish-label rejection on v3. The updated validator passed the individual and stack suites, including negative advice cases. The remaining delivery steps are runtime pinning, independent review and verification of the draft. Live acceptance requires a subsequent on-demand review.
