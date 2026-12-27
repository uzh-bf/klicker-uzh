# Recover hosted reviews of large changes

A long review can lose its last requests when its loopback adapter closes. Even with time and tokens left, the workflow then refuses to resume unless another full task timeout fits. A task timeout applies to one group of files. A review can run many groups in sequence.

The requested fix covers the manual individual and stack review paths in one change targeting `v3`. The first useful result is a synthetic late partial review that reuses its completed files and produces a validated complete result with the original budget.

## Execution

1. Share the attempt launcher between the two trusted workflow jobs in `.github/scripts/run-final-ocr.sh`. Bind it into the existing policy digest. Calculate a wall clock allowance from the job start, including time spent on setup and preview. Keep the 90-minute jobs and the last 10 minutes for individual finalization or 20 for stack topology and finalization. Allow for later incremental ranges and reserve a bounded portion of the initial allowance for one resume.
2. Limit the per-group and request timeouts to the available window and the existing maxima. Give the manual adapter the same bounded window, with extra time for the CLI to finish and a separate hard stop for a stuck process. Keep other adapter callers on their existing defaults. Report only fixed timing fields. Preserve preflight, immutable ranges, checkpoint validation, token ceilings, shared advisor allowance and rejection of incomplete results. Keep automatic draft review disabled.
3. Follow [ADR 0055](../docs/adr/0055-pinned-ocr-source-runtime.md) for the shared adapter change. Commit the verified runtime manifest, then pin the reference caller to the immutable runtime commit. Update the CI guide and verify the integrated source with independent review before delivery.

## Time allocation

The shared launcher starts a range in `.github/workflows/check-ocr-final-review.yml` by dividing the remaining code time equally among the outstanding ranges including this one. It fixes that deadline for both attempts. Subsequent ranges reclaim unused time. Refuse invalid clocks and empty range sets. Require at least three minutes at the start and again after preview for each attempt, including a resume. This leaves at least two minutes after shutdown time is deducted. Bound the version check and preview and recalculate after preview.

When at least ten minutes remain and the job still has a resume, hold back half the range time up to ten minutes. Smaller windows and resumes can use the remaining range time. The stack shares one resume across all ranges. Deduct one minute from each attempt for shutdown. Pass the result to the adapter via `--final-lifetime-seconds` only for manual `ocr review` with `--ocr-config`, bounded at 4,800 seconds. The task uses whole minutes up to 45 for individual reviews or 30 for stacks. Match the HTTP timeout in seconds. Allow 40 seconds after adapter closure to return a result, then signal the process group with TERM and enforce KILL after 15 seconds. Hard timeout fails the attempt. The remaining margin covers startup.

## Checks and limits

- Extend the shell harness in `.github/scripts/final-ai-review.test.js` to exercise a late resume, shared stack time, clock errors, exhausted windows and process timeout. Use synthetic results to check reuse, complete coverage and accounting. Keep existing rejection tests for invalid lineage, exhausted budgets and second failures.
- Check the new launcher in the `.github/scripts/final-ai-review.js` policy digest. Exercise the lifetime option, default and active shutdown of `.github/scripts/ocr-mistral-adapter.cjs` in its adjacent test suite. Update `.github/open-code-review/runtime-manifest.json`, `.github/workflows/check-ocr-review.yml` and `docs/ci-and-deployment.md`. Run the review and workflow contract suites, verify the pin and release, inspect staged data, scan secrets and check formatting. Use draft CI for the selected checks and pinned engine qualification.
- The user requested a hosted review fix. The implementation owner handles bounded corrections through a reviewed draft PR and source CI. Keep merge, readiness, release, deployment, unrelated preview work and replay of prior reviews separate. Live proof requires the updated trusted default branch.
- Stop for a material change in review coverage, authority or spend limits. Revert the launcher, adapter and caller pin together if needed. No session moves between jobs.

## Progress

Both existing launchers refused a synthetic late resume before reaching the adapter. The shared launcher now completes synthetic individual and stack recoveries with exact reuse and combined accounting. The adapter tests passed, and an isolated GNU timeout check confirmed that a stalled child fails and restores its configuration. Independent review identified that closing the adapter at expiry could leave the CLI retrying refused connections. The manual adapter now rejects queued requests locally during the bounded shutdown window. The focused advisor in `.github/scripts/ocr-review-tools.cjs` shares the attempt lifetime. A synthetic expiry test verified cancellation and no additional upstream requests. Review of the correction, draft delivery and CI remain open.
