# Chatbot & Live Quiz k6 Load and Performance Testing

This directory contains k6 load and performance testing suites for KlickerUZH endpoints, including live-quiz response workloads and the Next.js chat platform (`apps/chat`).

## Safety & Execution Boundaries

- **Environment separation:** By default, scripts target Staging (`chat.klicker.stg.df-app.ch`). Running against Production (`chat.klicker.uzh.ch`) strictly requires explicit confirmation via `KLICKER_ALLOW_PRODUCTION=true`.
- **Cost & write safety for chat turns:** `chatbot-turn.js` triggers genuine AI model inference, MCP tool calls, database credit decrements, and chat thread persistence. It requires `KLICKER_ALLOW_SIDE_EFFECTS=true` and caps iterations via `MAX_TURNS` (default: 2, max: 10).
- **Secret hygiene:** Never pass plaintext secrets or raw tokens in committed scripts. Use `rs-infisical-operator` to inject secrets at runtime from the `klicker-dev` profile.
- **Values-free reporting:** Test output must report only request rates, durations, status codes, and boolean check results. Do not output session tokens, personal participant identifiers, or full model answer bodies.

---

## Local classroom comparison

Run from a linked worktree with a disposable Devrouter database. On a **brand-new** worktree, initialize it once, before opening the Playwright runner. Skip this step on an existing workspace.

```sh
devrouter ensure . --profile manage,live-quiz --initialize-new --json
```

From the host, use the same command and class size for each revision. The default is 30 students. Set `CLASSROOM_SIZE` between 4 and 600. `CLASSROOM_THINK_MS` controls the time students spend reading each question before the first answer. It defaults to 4,000 ms and accepts 0–30,000. Compare at least three runs per scenario with identical reading times. Set it to zero for a rapid transition stress test.

```sh
classroom_run() {
  node util/run-playwright-host.mjs -- --ci-runtime --preserve-database \
    --runtime-profile manage,live-quiz --config=classroom.config.ts "$@"
}
classroom_run
CLASSROOM_SIZE=501 classroom_run --repeat-each=3
CLASSROOM_SIZE=501 CLASSROOM_WITHDRAWALS=1 classroom_run --repeat-each=3
CLASSROOM_SIZE=501 CLASSROOM_PRIVATE_POINTS=1 classroom_run --repeat-each=3
CLASSROOM_SIZE=501 CLASSROOM_PRIVATE_POINTS=1 CLASSROOM_WITHDRAWALS=1 classroom_run --repeat-each=3
```

Use the first two commands for the baseline. The third runs the withdrawal worker with the original scoring implementation. The last two require private points, first without the background work and then with the withdrawal worker. Run only the modes supported by the checkout. The flags select the test workload and expected results. They do not turn on application features. To compare an unmerged change, apply the same simulation files to both checkouts and keep the application diff separate. Stop the exact runtime with `devrouter stop .` after testing.

- The dedicated config skips the suite-wide reset and seed. It requires local routes and a marked test database, creates the missing activities view through the standard helper and removes only the synthetic accounts and course it creates. Use an isolated test workspace. The regular application can still leave short-lived cache entries and scheduled aggregation tasks.
- Chromium drives the lecturer and one registered student. The remaining synthetic accounts submit through the same response API with distinct signed test sessions, up to 40 requests at a time. This measures a burst of answers, not a full browser or WebSocket connection per student. Quiz and practice answers use the browser's actual request shapes.
- The lecturer opens and closes two blocks. Each tally must reach the full class size. Stored answer counts, public leaderboard membership, scores, XP and timelines must agree with the cohort. One in five students keeps their score private. Research and learning analytics choices vary independently. A separate practice round uses up to 32 participants on one question by default. Set `CLASSROOM_PRACTICE_SIZE` from 2 through the class size to change the burst. The browser submits first and the remaining practice requests start concurrently.
- Withdrawal mode requires at least 200 students. It invokes the scheduled handler inside the container with the queue limited to this run's participants. Separate groups of students withdraw during both answer bursts, both block closures and quiz completion. Each phase must demonstrate progress and remove the selected derivatives. The runner seeds a prior grant and subsequent refusal for these accounts. This exercises the handler independently of the cron trigger.

To check recovery on a checkout with the lecturer timeout fix, set `CLASSROOM_STALLED_POLLS` to 1–3. After the first vote appears, the browser holds that many consecutive cockpit GETs open. The first block must still reach the full count. The runner reports `recoveryMs` from the first held read to the full visible tally. Keep these runs separate from normal timings. The default is zero.

```sh
CLASSROOM_SIZE=501 CLASSROOM_PRACTICE_SIZE=501 classroom_run --repeat-each=3
CLASSROOM_SIZE=501 CLASSROOM_STALLED_POLLS=3 classroom_run
```

Compare successful runs on the same machine. `BLOCK` reports milliseconds to display, acknowledge the burst, show the full count and close the block, plus p95 request time and acknowledged requests per second. The count includes the cockpit polling interval. `END` measures the finish action through return to the activities page and confirmation of the stored state. `PRACTICE` records concurrent requests and persisted counts. Review failures before comparing medians. A failed run is never a performance sample. The runner records each successful run in `playwright/test-results/*/classroom.json`. Copy the reports before the next invocation replaces the results directory. A run that detects a gateway or response failure fails without retrying the answer. Compare status codes and the last reported cockpit counts before assuming an accepted answer reached the worker.

## Test Scripts

### 1. `chatbot-http.js` (Anonymous HTTP Canary / Baseline)

Evaluates public endpoint performance, route redirects, disclaimer availability (401 unauthenticated check), and credit preflight checks.

```bash
# Run against Staging
KLICKER_BASE_URL=https://chat.klicker.stg.df-app.ch \
  KLICKER_CHATBOT_IDS="bd9ef6ed-27cd-47d1-bb65-b2b852f54fa1,66390140-2f5c-46e1-a8f4-cd466b7b4d86" \
  k6 run util/load-test/chatbot-http.js
```

### 2. `chatbot-auth.js` (Authenticated API Smoke)

Tests authenticated preflight checks (credits API, active disclaimer lookup) for one or more chatbots using a participant token or direct participant login.

```bash
# Run with direct participant login via Infisical
UV_CACHE_DIR=/tmp/uv-cache rs-infisical-operator --profile klicker-dev run \
  --map KLICKER_TESTSTUDENT_USERNAME=KLICKER_PARTICIPANT_USERNAME_OR_EMAIL \
  --map KLICKER_TESTSTUDENT_PASSWORD=KLICKER_PARTICIPANT_PASSWORD -- \
  k6 run -e TARGET_ENV=stg \
    -e KLICKER_BASE_URL=https://chat.klicker.stg.df-app.ch \
    -e KLICKER_API_URL=https://api.klicker.stg.df-app.ch \
    -e KLICKER_CHATBOT_IDS="bd9ef6ed-27cd-47d1-bb65-b2b852f54fa1,66390140-2f5c-46e1-a8f4-cd466b7b4d86" \
    -e KLICKER_ALLOW_LOGIN=true \
    util/load-test/chatbot-auth.js
```

### 3. `chatbot-turn.js` (Authenticated Chat Turn & SSE Streaming)

Executes real conversational turns against `/api/chatbots/[chatbotId]/chat`. Validates SSE streaming events, finish state, and MCP retrieval latency.

```bash
# Run 1-2 chat turns in Staging
UV_CACHE_DIR=/tmp/uv-cache rs-infisical-operator --profile klicker-dev run \
  --map KLICKER_TESTSTUDENT_USERNAME=KLICKER_PARTICIPANT_USERNAME_OR_EMAIL \
  --map KLICKER_TESTSTUDENT_PASSWORD=KLICKER_PARTICIPANT_PASSWORD -- \
  k6 run -e TARGET_ENV=stg \
    -e KLICKER_BASE_URL=https://chat.klicker.stg.df-app.ch \
    -e KLICKER_API_URL=https://api.klicker.stg.df-app.ch \
    -e KLICKER_CHAT_BASE_URL=https://chat.klicker.stg.df-app.ch \
    -e KLICKER_CHATBOT_ID=66390140-2f5c-46e1-a8f4-cd466b7b4d86 \
    -e KLICKER_CHAT_MODE=tutor \
    -e KLICKER_SELECTED_MODEL=auto \
    -e KLICKER_ALLOW_LOGIN=true \
    -e KLICKER_ALLOW_SIDE_EFFECTS=true \
    util/load-test/chatbot-turn.js
```

### 4. `k6.js` (Live Quiz Multi-user Load Test)

Legacy multi-stage load tester simulating concurrent student voting responses against `response-api`.

```bash
KLICKER_SESSION_TOKEN=<session-token> \
  KLICKER_PARTICIPANT_TOKEN=<participant-token> \
  LIVE_QUIZ_ID=<live-quiz-id> \
  k6 run util/load-test/k6.js
```

---

## Pre-requisites for Chatbot Testing

1. **Course enrollment:** The test participant must be enrolled in the course hosting the target chatbot (`Participation` record).
2. **Disclaimer acceptance:** If the chatbot requires a disclaimer, the participant must have an active `ChatUsageCredits` record with `disclaimerAcceptedAt` populated. Use `prd-disclaimer-accept.sh` or staging prisma setup if running from cold storage.
3. **Model selection:** When testing production or staging chatbots set to `auto-only`, pass `KLICKER_SELECTED_MODEL=auto`.

---

## Environment URL Matrix

| Setting                 | Staging (`stg`)                      | Production (`prd`)                   |
| ----------------------- | ------------------------------------ | ------------------------------------ |
| `KLICKER_BASE_URL`      | `https://chat.klicker.stg.df-app.ch` | `https://chat.klicker.uzh.ch`        |
| `KLICKER_API_URL`       | `https://api.klicker.stg.df-app.ch`  | `https://backend-sls.klicker.uzh.ch` |
| `KLICKER_CHAT_BASE_URL` | `https://chat.klicker.stg.df-app.ch` | `https://chat.klicker.uzh.ch`        |

---

## Troubleshooting & Common Pitfalls

- **`uv` cache permission error (`Operation not permitted`):**
  Prefix commands with `UV_CACHE_DIR=/tmp/uv-cache`.
- **`KLICKER_API_URL must be an explicit origin`:**
  Pass the base origin only (e.g. `https://api.klicker.stg.df-app.ch`), without `/graphql` or trailing slashes.
- **HTTP 403 / 404 on first chat turn:**
  Verify disclaimer acceptance for the participant account before initiating chat turns.
- **Production guard rejection:**
  Set `KLICKER_ALLOW_PRODUCTION=true` only after verifying approvals for production testing.
