import { prisma } from '@klicker-uzh/prisma'
import { ElementInstanceType, Prisma } from '@klicker-uzh/prisma/client'
import type { ElementData } from '@klicker-uzh/types'
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  type BackfillOutcome,
  type FsrsFieldValues,
  planFsrsBackfill,
} from './fsrsBackfill/replay.js'

// ! One-time backfill of the FSRS-7 state of existing question responses
// (ADR 0059).
// Every response is replayed from its stored answers.
// fsrsStability, fsrsStabilityFast, fsrsDifficulty and nextDueAt are
// overwritten.
// Other fields, including the retired SM-2 fields, stay unchanged.
//
// Run it while KlickerUZH accepts no answers, after the migration that adds the
// FSRS fields:
//   1. dry run:   pnpm --filter @klicker-uzh/graphql exec tsx src/scripts/2026-12-02_backfill_fsrs_state.ts
//   2. write run: DRY_RUN=false pnpm --filter @klicker-uzh/graphql exec tsx src/scripts/2026-12-02_backfill_fsrs_state.ts
//   3. write run again: it must report 0 responses to update
// To undo a write run: ROLLBACK=<receipt file> with the same command.
// Against staging or production, use `script:stg` / `script:prod` instead of
// `exec tsx`.
//
// Safety:
// - Dry run by default: prints the target database and a summary, and records
//   the run in src/scripts/_local/ (ignored by Git). A write run requires a
//   dry run of the same database from the last 24 hours.
// - Rows are written in chunks of one statement each, and only if unchanged
//   since they were read. The statement returns the stored values, which are
//   compared with the plan.
// - Each chunk's previous and new values are appended to the run's receipt
//   before it is written. A rollback restores rows that still hold this run's
//   values and leaves rows changed since alone.
// - Reruns are safe: the replay is deterministic, so rows that already hold
//   the replayed values are not written again.
// The receipts contain response ids and FSRS values only, no participant data.

const DRY_RUN = process.env.DRY_RUN !== 'false'
const ROLLBACK = process.env.ROLLBACK
// element instances read and planned together
const INSTANCE_BATCH_SIZE = 50
// responses written in one statement
const WRITE_CHUNK_SIZE = 500
const MAX_DRY_RUN_AGE_MS = 24 * 60 * 60 * 1000
const OUTPUT_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '_local'
)
const PREFIX = 'backfill_fsrs_state'

type Update = Extract<BackfillOutcome, { status: 'update' }>

type ReceiptLine = {
  id: number
  before: FsrsFieldValues
  after: FsrsFieldValues
}

// host, port and database name, without credentials
function targetDatabase(): string {
  const url = new URL(process.env.DATABASE_URL ?? '')
  return `${url.hostname}:${url.port || '5432'}${url.pathname}`
}

function chunks<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, ix) =>
    items.slice(ix * size, (ix + 1) * size)
  )
}

// reads all practice-quiz and microlearning element instances in batches of
// INSTANCE_BATCH_SIZE, ordered by id, so that each one is processed once
async function* instanceBatches() {
  let cursor = 0
  while (true) {
    const instances = await prisma.elementInstance.findMany({
      where: {
        type: {
          in: [
            ElementInstanceType.PRACTICE_QUIZ,
            ElementInstanceType.MICROLEARNING,
          ],
        },
        id: { gt: cursor },
      },
      select: { id: true, elementData: true },
      orderBy: { id: 'asc' },
      take: INSTANCE_BATCH_SIZE,
    })
    if (instances.length === 0) return
    cursor = instances.at(-1)!.id
    yield instances
  }
}

// loads the responses and stored answers of a batch of instances and decides
// per response what to write (see fsrsBackfill/replay.ts)
async function planBatch(
  instances: { id: number; elementData: ElementData }[]
): Promise<BackfillOutcome[]> {
  const ids = instances.map((instance) => instance.id)
  const [responses, answers] = await Promise.all([
    prisma.questionResponse.findMany({
      where: { elementInstanceId: { in: ids } },
      select: {
        id: true,
        participantId: true,
        elementInstanceId: true,
        trialsCount: true,
        updatedAt: true,
        fsrsStability: true,
        fsrsStabilityFast: true,
        fsrsDifficulty: true,
        nextDueAt: true,
      },
    }),
    prisma.questionResponseDetail.findMany({
      where: { elementInstanceId: { in: ids } },
      select: {
        id: true,
        participantId: true,
        elementInstanceId: true,
        createdAt: true,
        response: true,
      },
    }),
  ])

  return instances.flatMap((instance) =>
    planFsrsBackfill({
      elementData: instance.elementData,
      responses: responses.filter(
        (response) => response.elementInstanceId === instance.id
      ),
      answers: answers.filter(
        (answer) => answer.elementInstanceId === instance.id
      ),
    })
  )
}

type StoredFsrsValues = {
  id: number
  fsrsStability: number | null
  fsrsStabilityFast: number | null
  fsrsDifficulty: number | null
  nextDueAt: Date | null
}

// timestamps are stored as UTC wall-clock times without a time zone
function timestamp(value: Date | string | null) {
  return value === null ? null : new Date(value).toISOString()
}

// Writes a chunk in one statement
// Rows changed since they were read keep their values; the statement returns what it stored,
// which is compared with the plan.
async function writeChunk(updates: Update[], receiptPath: string) {
  for (const update of updates) {
    const line: ReceiptLine = {
      id: update.responseId,
      before: update.before,
      after: update.after,
    }
    appendFileSync(receiptPath, `${JSON.stringify(line)}\n`)
  }

  const values = updates.map(
    (update) =>
      Prisma.sql`(${update.responseId}::integer, ${timestamp(update.updatedAt)}::timestamp(3), ${update.after.fsrsStability}::double precision, ${update.after.fsrsStabilityFast}::double precision, ${update.after.fsrsDifficulty}::double precision, ${timestamp(update.after.nextDueAt)}::timestamp(3))`
  )
  const stored = await prisma.$queryRaw<StoredFsrsValues[]>(Prisma.sql`
    UPDATE "QuestionResponse" AS r
    SET "fsrsStability" = v.stability,
        "fsrsStabilityFast" = v.stability_fast,
        "fsrsDifficulty" = v.difficulty,
        "nextDueAt" = v.next_due_at,
        "updatedAt" = now()
    FROM (VALUES ${Prisma.join(values)})
      AS v(id, updated_at, stability, stability_fast, difficulty, next_due_at)
    WHERE r.id = v.id AND r."updatedAt" = v.updated_at
    RETURNING r.id, r."fsrsStability", r."fsrsStabilityFast",
      r."fsrsDifficulty", r."nextDueAt"
  `)

  const planned = new Map(updates.map((update) => [update.responseId, update]))
  const mismatches = stored.filter((row) => {
    const after = planned.get(row.id)?.after
    return (
      !after ||
      row.fsrsStability !== after.fsrsStability ||
      row.fsrsStabilityFast !== after.fsrsStabilityFast ||
      row.fsrsDifficulty !== after.fsrsDifficulty ||
      row.nextDueAt?.getTime() !== after.nextDueAt.getTime()
    )
  }).length

  return {
    applied: stored.length,
    changedSinceRead: updates.length - stored.length,
    mismatches,
  }
}

function requireRecentDryRun(database: string) {
  const dumps = readdirSync(OUTPUT_DIR)
    .filter((file) => file.startsWith(`${PREFIX}_dry_run_`))
    .map(
      (file) =>
        JSON.parse(readFileSync(path.join(OUTPUT_DIR, file), 'utf8')) as {
          database: string
          createdAt: string
        }
    )
  const recent = dumps.some(
    (dump) =>
      dump.database === database &&
      Date.now() - new Date(dump.createdAt).getTime() < MAX_DRY_RUN_AGE_MS
  )
  if (!recent) {
    throw new Error(
      `No dry run of this database in the last 24 hours in ${OUTPUT_DIR}. Run the script without DRY_RUN=false first and review its summary.`
    )
  }
}

async function rollback(receiptPath: string) {
  const lines = readFileSync(receiptPath, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as ReceiptLine)

  let restored = 0
  for (const chunk of chunks(lines, WRITE_CHUNK_SIZE)) {
    const values = chunk.map(
      ({ id, before, after }) =>
        Prisma.sql`(${id}::integer, ${after.fsrsStability}::double precision, ${after.fsrsStabilityFast}::double precision, ${after.fsrsDifficulty}::double precision, ${timestamp(after.nextDueAt)}::timestamp(3), ${before.fsrsStability}::double precision, ${before.fsrsStabilityFast}::double precision, ${before.fsrsDifficulty}::double precision, ${timestamp(before.nextDueAt)}::timestamp(3))`
    )
    // only update rows that still hold the values this run wrote
    const rows = await prisma.$queryRaw<{ id: number }[]>(Prisma.sql`
      UPDATE "QuestionResponse" AS r
      SET "fsrsStability" = v.before_stability,
          "fsrsStabilityFast" = v.before_stability_fast,
          "fsrsDifficulty" = v.before_difficulty,
          "nextDueAt" = v.before_next_due_at,
          "updatedAt" = now()
      FROM (VALUES ${Prisma.join(values)})
        AS v(id, stability, stability_fast, difficulty, next_due_at,
          before_stability, before_stability_fast, before_difficulty,
          before_next_due_at)
      WHERE r.id = v.id
        AND r."fsrsStability" IS NOT DISTINCT FROM v.stability
        AND r."fsrsStabilityFast" IS NOT DISTINCT FROM v.stability_fast
        AND r."fsrsDifficulty" IS NOT DISTINCT FROM v.difficulty
        AND r."nextDueAt" IS NOT DISTINCT FROM v.next_due_at
      RETURNING r.id
    `)
    restored += rows.length
  }
  console.log(
    `Restored ${restored} of ${lines.length} rows; ${lines.length - restored} were not written by this run or changed since.`
  )
}

async function backfill(database: string, timestamp: string) {
  if (!DRY_RUN) requireRecentDryRun(database)

  const statusCounts = new Map<BackfillOutcome['status'], number>()
  const totals = { applied: 0, changedSinceRead: 0, mismatches: 0 }
  const gaps = { responses: 0, missingAnswers: 0 }
  const receiptPath = path.join(
    OUTPUT_DIR,
    `${PREFIX}_dump_after_${timestamp}.jsonl`
  )

  let instanceCount = 0
  for await (const instances of instanceBatches()) {
    instanceCount += instances.length
    const outcomes = await planBatch(instances)
    for (const outcome of outcomes) {
      statusCounts.set(
        outcome.status,
        (statusCounts.get(outcome.status) ?? 0) + 1
      )
      if ('missingAnswers' in outcome && outcome.missingAnswers > 0) {
        gaps.responses++
        gaps.missingAnswers += outcome.missingAnswers
      }
    }
    const updates = outcomes.filter(
      (outcome): outcome is Update => outcome.status === 'update'
    )

    if (!DRY_RUN) {
      for (const chunk of chunks(updates, WRITE_CHUNK_SIZE)) {
        const result = await writeChunk(chunk, receiptPath)
        totals.applied += result.applied
        totals.changedSinceRead += result.changedSinceRead
        totals.mismatches += result.mismatches
      }
    }
    console.log(`processed ${instanceCount} element instances`)
  }

  console.log(`\n${DRY_RUN ? 'DRY RUN' : 'WRITE RUN'}: responses by outcome`)
  console.table(Object.fromEntries(statusCounts))
  console.log(
    `responses with answer attempts that have no stored answer: ${gaps.responses} (${gaps.missingAnswers} ${gaps.missingAnswers === 1 ? 'answer' : 'answers'} missing; the stored answers are replayed)`
  )

  if (DRY_RUN) {
    // record this dry run, which a later write run requires
    writeFileSync(
      path.join(OUTPUT_DIR, `${PREFIX}_dry_run_${timestamp}.json`),
      JSON.stringify({
        database,
        createdAt: new Date().toISOString(),
        counts: Object.fromEntries(statusCounts),
      })
    )
    console.log('\nNothing was written. Run with DRY_RUN=false to apply.')
  } else {
    console.log(
      `\nVerification Summary: ${totals.applied - totals.mismatches} Successes, ${totals.mismatches} Mismatches`
    )
    console.log(
      `rows changed since they were read (not written; rerun to update): ${totals.changedSinceRead}`
    )
    console.log(
      existsSync(receiptPath)
        ? `receipt with previous and new values: ${receiptPath}`
        : 'nothing was written, so there is no receipt'
    )
  }
}

async function run() {
  mkdirSync(OUTPUT_DIR, { recursive: true })
  const database = targetDatabase()
  const mode = ROLLBACK ? 'ROLLBACK' : DRY_RUN ? 'DRY RUN' : 'WRITE RUN'
  console.log(`${mode} against ${database}`)

  if (ROLLBACK) {
    await rollback(path.resolve(ROLLBACK))
    return
  }
  await backfill(database, new Date().toISOString().replace(/[:.]/g, '-'))
}

try {
  await run()
} finally {
  await prisma.$disconnect()
}
