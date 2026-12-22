---
type: Async Architecture
title: Async & Workers
description: The Hatchet response pipeline, worker runtime contract, task catalog, course jobs, and what silently breaks without workers.
timestamp: '2026-12-22'
tags:
  - backend
  - hatchet
---

# Async & Workers

**Without workers, publication, scheduling and live responses break silently.** Publishing enqueues Hatchet work. If the engine or the general worker is down, mutations fail with `workflow not found`, or scheduled activities never go live. Live-quiz answers are accepted by the UI but never reach the cockpit without the response processor. When a feature "does nothing" locally, check the workers first.

## Key points

- Two worker types do the work: the response processor handles answers, and the general worker handles everything scheduled or long-running.
- `HATCHET_CLIENT_HOST_PORT` and `HATCHET_API_URL` must point to the same Hatchet installation. Healthy workers prove only the first.
- Tasks can run more than once, so every handler must be safe to retry.
- PostgreSQL decides whether a course duplication succeeded. Redis only shows progress.
- Never run a worker under `tsx --watch` or `node --watch`.

## Topology

```
student answer → apps/response-api (HTTP) → Hatchet event
                                              ↓
        apps/hatchet-worker-response-processor (consume + re-emit)
                                              ↓
        apps/hatchet-worker-general (aggregation + scheduled jobs)
```

Tasks are defined in `packages/hatchet/src/index.ts:prepareHatchetTasks`. Their handlers are service functions that `@klicker-uzh/graphql` exports as `HatchetHandlers`, so workers and backend share one implementation. The backend also exposes the tasks as `ctx.tasks`.

**Hatchet clients use two endpoints**, which must belong to the same installation: `HATCHET_CLIENT_HOST_PORT` (gRPC, workers and events) and `HATCHET_API_URL` (HTTP, scheduled runs). A healthy worker proves only the first. Publication can still fail when the HTTP URL points to a retired service.

`apps/response-api` accepts `POST /AddResponse`. Regular responses emit `response-received:authenticated` or `:anonymous`. With `ASSESSMENT_MODE=true` it verifies a signed correlation key, removes duplicates through the assessment Redis, and emits `response-received:assessment`.

## Worker runtime contract

| Mode             | Worker name                                    | Health port | Workflows                                                        |
| ---------------- | ---------------------------------------------- | ----------: | ---------------------------------------------------------------- |
| General          | `hatchet-worker-general`                       |        8001 | `HATCHET_WORKFLOWS`, or all when empty; unknown keys are skipped |
| Regular response | `hatchet-worker-response-processor`            |        8002 | Authenticated and anonymous responses                            |
| Assessment       | `hatchet-worker-response-processor-assessment` |        8003 | Assessment responses and aggregation                             |

- Slots are **per pod**: 100 for ordinary and 1000 for durable tasks (`HATCHET_WORKER_SLOTS`, `HATCHET_WORKER_DURABLE_SLOTS`). `HATCHET_WORKER_HEALTH_PORT` and `HATCHET_WORKER_STARTUP_TIMEOUT_MS` override the other defaults. Measure queue depth and task duration before changing them.
- `ASSESSMENT_MODE` selects the processor mode. Never give both processor deployments the same `HATCHET_WORKER_NAME`.
- `/healthz` stays 200 while a worker drains. `/readyz` is 200 only when it is ready. Readiness is a rollout signal; intake stops when the SDK unregisters its listener.
- A worker gets 90 seconds to finish after `SIGTERM`. Tasks can run again after that, so handlers must be safe to retry.
- Staging allows eviction of its single-replica workers (`minAvailable: 0`), so a node drain can interrupt processing there.

Replica ownership between Argo CD and autoscaling is covered in [CI and deployment](./ci-and-deployment.md#replica-ownership).

## Task catalog

The authoritative list is `prepareHatchetTasks`. The groups are:

- **Responses:** three processing tasks and `aggregate-block-closure-*` for live quizzes.
- **Activity lifecycle:** `publish-scheduled-*` and `end-expired-*`.
- **Daily jobs (midnight):** group averages, random group assignment, weekly timeline.
- **Course jobs:** duplication, its stale-job sweep, and deletion (below).
- **Knowledge bases:** ingestion, graph builds and maintenance ([Knowledge bases](./knowledge-bases.md)). Their deployment switches apply after `HATCHET_WORKFLOWS`, so naming a disabled workflow does not enable it.
- **Audit log and push notifications.**

## Course duplication and deletion

**Duplication** returns a job ID at once and copies in one database transaction. Redis holds progress, PostgreSQL holds the truth: a course whose ID equals the job ID proves success, whatever Redis says.

- One duplication runs at a time; others wait up to 60 minutes.
- A renewable lease and a heartbeat distinguish a slow job from a dead one. A sweep every five minutes closes abandoned jobs after checking PostgreSQL.
- To trace a report, scan `course-duplication:source:<userId>:*`, read `course-duplication:job:<jobId>`, and look for a course with that ID. Job records expire after 24 hours. Permission rows in `AuditLogEntry` remain.
- After a rollback, queued events stay unprocessed. No partial copies exist, and users can submit again.

**Deletion** sets `Course.deletionRequestedAt`, which hides the course from every read, and then deletes in the background. The worker checks permission, assessment mode and published live quizzes again. If a check or the last retry fails, it clears the marker and the course reappears.

Before rolling back course deletion, let pending markers drain. Older code ignores the marker and shows the course again.

What is copied and deleted is described in the [Domain model](./domain-model.md#course-duplication).

## Running locally

`devrouter ensure . --profile live-quiz` starts the response API and both workers and checks their health. The `hatchet` service mints the client token. Workers need the same `DATABASE_URL`, `APP_SECRET` and Redis settings as the apps; a worker on the wrong database processes events without a visible error.

Development workers compile with Rollup and run under nodemon. **Do not switch them to `tsx --watch` or `node --watch`**: the watch messages crash Hatchet's heartbeat thread after about four seconds ([solution](./solutions/runtime-error/hatchet-heartbeat-workers-crash-under-in-process-watch-mode.md)).
