// Burst baseline for apps/response-api (live-quiz path).
//
// Open-model load (arrival rate, not VUs): models a lecture hall where many
// students submit within seconds of a question opening. Measures how many
// requests per second one deployment absorbs before latency or errors climb,
// so the result can be compared against Hatchet engine, Redis and pod metrics.
//
// Default path is anonymous (no cookie): it needs no credentials and exercises
// JSON parsing plus the awaited Hatchet event push. Set
// KLICKER_PARTICIPANT_TOKEN to send the authenticated variant instead.
//
//   LIVE_QUIZ_ID=<running stg quiz> INSTANCE_ID=<open instance> \
//     k6 run util/load-test/response-api-burst.js
//
// Tunables: PEAK_RPS (default 300), HOLD_RPS (default 150), PRE_VUS,
// MAX_VUS, RESPONSE_API_URL. Production requires KLICKER_ALLOW_PRODUCTION=true.

import { check } from 'k6'
import http from 'k6/http'
import { Counter, Trend } from 'k6/metrics'

const baseUrl =
  __ENV.RESPONSE_API_URL || 'https://response-api.klicker.stg.df-app.ch'
const liveQuizId = __ENV.LIVE_QUIZ_ID
const instanceId = Number(__ENV.INSTANCE_ID)
const participantToken = __ENV.KLICKER_PARTICIPANT_TOKEN
const peak = Number(__ENV.PEAK_RPS || 300)
const hold = Number(__ENV.HOLD_RPS || 150)

if (!liveQuizId || !__ENV.INSTANCE_ID) {
  throw new Error('LIVE_QUIZ_ID and INSTANCE_ID must be set')
}
if (
  !Number.isInteger(instanceId) ||
  !Number.isFinite(peak) ||
  !Number.isFinite(hold) ||
  peak <= 0 ||
  hold <= 0
) {
  throw new Error('INSTANCE_ID, PEAK_RPS and HOLD_RPS must be positive numbers')
}

// Evaluate the production guard on the parsed host, not the raw URL string.
const originMatch = baseUrl.match(/^https?:\/\/([^/?#]+)\/?$/i)
if (!originMatch) {
  throw new Error('RESPONSE_API_URL must be an explicit http(s) origin')
}
const host = originMatch[1].toLowerCase().replace(/:\d+$/, '')
const isStagingOrDev =
  host.includes('.stg.') || host === 'localhost' || host.endsWith('.localhost')
if (!isStagingOrDev && __ENV.KLICKER_ALLOW_PRODUCTION !== 'true') {
  throw new Error('Non-staging target requires KLICKER_ALLOW_PRODUCTION=true')
}
const origin = baseUrl.replace(/\/$/, '')

export const options = {
  scenarios: {
    burst: {
      executor: 'ramping-arrival-rate',
      startRate: 5,
      timeUnit: '1s',
      preAllocatedVUs: Number(__ENV.PRE_VUS || 200),
      maxVUs: Number(__ENV.MAX_VUS || 1500),
      stages: [
        { duration: '30s', target: 10 }, // warm-up
        { duration: '10s', target: hold }, // question opens
        { duration: '60s', target: hold }, // sustained answering
        { duration: '10s', target: peak }, // spike
        { duration: '30s', target: peak },
        { duration: '20s', target: 0 }, // drain
      ],
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{expected_response:true}': ['p(95)<300', 'p(99)<1000'],
  },
  summaryTrendStats: ['avg', 'p(50)', 'p(90)', 'p(95)', 'p(99)', 'max'],
}

const ackLatency = new Trend('response_api_ack_ms', true)
const statusCount = new Counter('response_api_status')

export default function () {
  const choices = [0, 1, 2, 3].map((ix) => ({ ix, selected: false }))
  choices[Math.floor(Math.random() * choices.length)].selected = true

  const params = {
    headers: { 'Content-Type': 'application/json' },
    tags: { name: 'AddResponse' },
  }
  if (participantToken) {
    params.headers.Cookie = `participant_token=${participantToken}`
  }

  const res = http.post(
    `${origin}/AddResponse`,
    JSON.stringify({
      liveQuizId,
      instanceId,
      response: { choices },
    }),
    params
  )

  ackLatency.add(res.timings.duration)
  statusCount.add(1, { status: String(res.status) })
  check(res, { 'status 200': (r) => r.status === 200 })
}
