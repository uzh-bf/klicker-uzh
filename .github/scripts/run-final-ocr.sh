#!/usr/bin/env bash
# Sourced by both trusted manual review jobs under set -euo pipefail.
OCR_ADAPTER_LIFETIMES=0
RESUME_USED=false

ocr_now() {
  local now
  now="$(date +%s)"
  if [[ ! "${REVIEW_JOB_STARTED_AT:-}" =~ ^[1-9][0-9]{0,9}$ ||
        ! "$now" =~ ^[1-9][0-9]{0,9}$ ]] || (( now < REVIEW_JOB_STARTED_AT )); then
    echo 'Invalid OCR job clock' >&2
    return 1
  fi
  echo "$now"
}

# Keep the final 10 minutes for cleanup and publication, plus 10 for stack
# topology. Divide unused time again at each layer, never on a resume.
begin_ocr_range() {
  local pending="${2:-1}" code_minutes
  case "$1" in
    individual) code_minutes=80; OCR_TASK_MAX=45 ;;
    stack) code_minutes=70; OCR_TASK_MAX=30 ;;
    *) return 1 ;;
  esac
  [[ "$pending" =~ ^[1-9][0-9]{0,8}$ ]] || return 1
  OCR_RANGE_START="$(ocr_now)"
  local left=$((REVIEW_JOB_STARTED_AT + code_minutes * 60 - OCR_RANGE_START))
  OCR_RANGE_DEADLINE=$((OCR_RANGE_START + left / pending))
}

check_ocr_window() {
  if (( $1 < OCR_RANGE_START || OCR_RANGE_DEADLINE - $1 < 180 )); then
    echo 'OCR stage=admission stop=insufficient_time' >>"$GITHUB_STEP_SUMMARY"
    echo 'Insufficient time for a bounded OCR attempt' >&2
    return 1
  fi
}

run_ocr_attempt() {
  local review_from="$1"
  local review_to="$2"
  local token_budget="$3"
  local output_path="$4"
  local session_id="${5:-}"
  local resume_args=()
  local now remaining reserve=0 phase=initial
  local version
  local exit_code=0
  now="$(ocr_now)"
  check_ocr_window "$now"
  if version=$(
    unset CMD_API_KEY
    timeout --kill-after=5 10 ocr version 2>/dev/null
  ); then
    if ! node .github/scripts/install-patched-ocr.cjs verify-version "${version}"; then
      exit_code=1
    fi
  else
    exit_code=$?
  fi
  if (( exit_code != 0 )); then
    printf 'OCR stage=version exit=%s\n' "${exit_code}" >>"${GITHUB_STEP_SUMMARY}"
    echo 'Pinned OCR executable verification failed; raw output is suppressed.' >&2
    return "${exit_code}"
  fi
  local prompt_limit=200000
  if ! (unset CMD_API_KEY; timeout --kill-after=10 120 ocr review --preview \
    --from "${review_from}" --to "${review_to}" \
    --max-tokens "${prompt_limit}" --format json --audience agent \
    --rule .github/open-code-review/final-review-rules.json) \
    >"${output_path}.preview-${prompt_limit}" 2>>"${STDERR_PATH}"; then
    echo 'OCR coverage preview failed; raw output is suppressed.' >&2
    return 1
  fi
  if ! node .github/scripts/final-ai-review.js validate-ocr-preview \
    "${output_path}.preview-${prompt_limit}" \
    >/dev/null 2>>"${STDERR_PATH}"; then
    printf 'OCR stage=preview-validation exit=1\n' >>"${GITHUB_STEP_SUMMARY}"
    echo 'OCR preview validation failed: malformed preview or oversized file exclusion; review refused.' >&2
    return 1
  fi
  # The preview spends real job time. A resume keeps its parent's range deadline.
  now="$(ocr_now)"
  check_ocr_window "$now"
  remaining=$((OCR_RANGE_DEADLINE - now))
  if [[ -n "${session_id}" ]]; then
    phase=resume
    resume_args=(--resume "${session_id}")
  elif [[ "$RESUME_USED" == false ]] && (( remaining >= 600 )); then
    reserve=$((remaining / 2))
    if (( reserve > 600 )); then reserve=600; fi
  fi

  # --timeout limits one file group. The adapter bounds the whole pass.
  # Leave 40s for a checkpoint, 15s for TERM/KILL and 5s of scheduling slack.
  local lifetime=$((remaining - reserve - 60))
  local task_minutes=$((lifetime / 60))
  if (( task_minutes > OCR_TASK_MAX )); then task_minutes=$OCR_TASK_MAX; fi
  printf 'OCR phase=%s remaining_seconds=%s adapter_seconds=%s task_minutes=%s\n' \
    "$phase" "$remaining" "$lifetime" "$task_minutes" >>"$GITHUB_STEP_SUMMARY"
  OCR_ADAPTER_LIFETIMES=$((OCR_ADAPTER_LIFETIMES + 1))
  printf 'adapter_lifetimes=%s\n' "${OCR_ADAPTER_LIFETIMES}" >>"${GITHUB_OUTPUT}"
  if OCR_ADAPTER_PROGRESS_FD=3 OCR_LLM_TIMEOUT=$((task_minutes * 60)) \
    timeout --kill-after=15 "$((lifetime + 40))" \
    node .github/scripts/ocr-mistral-adapter.cjs run \
    --final-lifetime-seconds "$lifetime" --ocr-config "${HOME}/.opencodereview/config.json" -- ocr review \
    --from "${review_from}" \
    --to "${review_to}" \
    --audience human \
    --effort low \
    --concurrency 2 \
    --timeout "$task_minutes" \
    --max-tokens "${prompt_limit}" \
    --max-tokens-budget "${token_budget}" \
    --format json \
    --background "${BACKGROUND}" \
    --rule .github/open-code-review/final-review-rules.json \
    "${resume_args[@]}" \
    3>&2 >"${output_path}" 2>>"${STDERR_PATH}"; then
    exit_code=0
  else
    exit_code=$?
  fi
  printf 'OCR stage=review exit=%s stdout_bytes=%s stderr_total_bytes=%s\n' \
    "${exit_code}" "$(wc -c <"${output_path}")" "$(wc -c <"${STDERR_PATH}")" \
    >>"${GITHUB_STEP_SUMMARY}"
  if (( exit_code != 0 )); then
    if (( exit_code == 124 || exit_code == 137 )); then
      echo 'OCR stage=review stop=process_timeout' >>"$GITHUB_STEP_SUMMARY"
    fi
    node .github/scripts/final-ai-review.js diagnose-ocr-failure \
      "${output_path}" >/dev/null || true
  fi
  return "${exit_code}"
}
