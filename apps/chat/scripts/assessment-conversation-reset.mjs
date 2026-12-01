#!/usr/bin/env node
// Emergency reset of one student's assessment (exam) chat conversation.
//
//   list   read-only: the exam bot's conversations with turn counts and times
//   reset  dry run by default: shows exactly which rows a reset removes
//          --all       removes every message; the thread row stays, so the
//                      student keeps their one conversation and starts again
//          --turns N   removes the last N questions (with their answers,
//                      failed markers and anything after them) and keeps
//                      the earlier turns
//
// An executed reset (--execute --confirm <plan hash>) first writes a full
// export of the conversation (every message column, attachments, credits row
// and the meeting clock start) and an audit line, then deletes under the same
// thread lock the chat route takes, re-checks the plan hash inside that lock
// and commits only when the exact planned rows were removed.
//
// Connection: DATABASE_URL. --expect-db must equal current_database().
// A database whose name contains "prod" or "prd" also needs
// KLICKER_ALLOW_PRODUCTION=true for --execute. Exports and the audit log
// contain exam content and personal data: --out-dir must be outside any Git
// checkout.
//
// The meeting clock counts from the earliest COMPLETED user message
// (apps/chat chat route). --turns keeps that message unless every turn is
// removed, so the clock keeps running; --all restarts it at the next
// question. The student must reload the chat page after a reset.

import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { appendFile, mkdir, open, readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { hostname, userInfo } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

export const EXPORT_VERSION = 1
// The chat route aborts a turn after maxDuration (60 s) and treats an
// IN_PROGRESS answer as abandoned after maxDuration + 30 s. The script waits
// longer (120 s) on purpose: finalizeChatTurn writes without the chat-thread
// lock, so no late finalize can change a row between the export and the
// delete. Do not lower this to the route's 90 s.
export const IN_PROGRESS_BOUND_MS = 120 * 1000
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// ---------------------------------------------------------------------------
// Pure planning (unit-tested)

function compareRows(a, b) {
  const t = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  if (t !== 0) return t
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0
}

/**
 * The active conversation path, chosen exactly like claimAssessmentTurn: the
 * last leaf (by createdAt, id) whose parent exists, followed up to the root.
 */
export function activePath(rows) {
  const sorted = [...rows].sort(compareRows)
  const byId = new Map(sorted.map((row) => [row.id, row]))
  const parents = new Set(sorted.map((row) => row.parentId))
  const tip =
    sorted
      .filter(
        (row) =>
          !parents.has(row.id) &&
          (row.parentId === null || byId.has(row.parentId))
      )
      .at(-1) ?? null
  const path = []
  for (
    let node = tip;
    node && !path.includes(node);
    node = node.parentId ? (byId.get(node.parentId) ?? null) : null
  ) {
    path.unshift(node)
  }
  return path
}

/** Every row whose ancestor chain reaches one of the given ids. */
export function descendantsOf(rows, rootIds) {
  const children = new Map()
  for (const row of rows) {
    if (!row.parentId) continue
    if (!children.has(row.parentId)) children.set(row.parentId, [])
    children.get(row.parentId).push(row.id)
  }
  const out = new Set(rootIds)
  const queue = [...rootIds]
  while (queue.length > 0) {
    const id = queue.pop()
    for (const child of children.get(id) ?? []) {
      if (!out.has(child)) {
        out.add(child)
        queue.push(child)
      }
    }
  }
  return out
}

/** Earliest COMPLETED user message: the meeting clock start. */
export function clockStart(rows) {
  const users = rows
    .filter((row) => row.role === 'user' && row.lifecycleStatus === 'COMPLETED')
    .sort(compareRows)
  return users[0] ? new Date(users[0].createdAt).toISOString() : null
}

/**
 * Turns on the active path: each user message with the rows after it up to
 * the next user message (its answer, or a FAILED marker).
 */
export function turnsOf(rows) {
  const turns = []
  for (const row of activePath(rows)) {
    if (row.role === 'user') turns.push({ question: row, answers: [] })
    else if (turns.length > 0) turns.at(-1).answers.push(row)
  }
  return turns
}

/**
 * Stable digest of the thread state and the requested operation. The execute
 * step recomputes it under the thread lock, so any row that changed, appeared
 * or vanished since the dry run aborts the reset.
 */
export function planHash({ threadId, mode, turns, rows }) {
  const state = [...rows]
    .sort(compareRows)
    .map((row) =>
      [
        row.id,
        row.parentId ?? '',
        row.role,
        row.lifecycleStatus,
        new Date(row.updatedAt).toISOString(),
      ].join('|')
    )
  return createHash('sha256')
    .update(JSON.stringify({ threadId, mode, turns: turns ?? null, state }))
    .digest('hex')
    .slice(0, 16)
}

/**
 * Builds the reset plan. Throws with an operator-readable message when the
 * request does not fit the stored conversation.
 */
export function buildPlan({ threadId, rows, mode, turns, now = new Date() }) {
  if (mode !== 'all' && mode !== 'turns') throw new Error('Unknown mode')
  const running = rows.filter(
    (row) =>
      row.role === 'assistant' &&
      row.lifecycleStatus === 'IN_PROGRESS' &&
      now.getTime() - new Date(row.createdAt).getTime() < IN_PROGRESS_BOUND_MS
  )
  if (running.length > 0) {
    throw new Error(
      'An answer is being generated right now. Wait two minutes and run the dry run again.'
    )
  }

  const allTurns = turnsOf(rows)
  let deleteIds
  if (mode === 'all') {
    deleteIds = new Set(rows.map((row) => row.id))
  } else {
    if (!Number.isInteger(turns) || turns < 1) {
      throw new Error('--turns must be a positive integer')
    }
    if (turns > allTurns.length) {
      throw new Error(
        `--turns ${turns} exceeds the ${allTurns.length} turns on the conversation path`
      )
    }
    const cut = allTurns[allTurns.length - turns].question
    deleteIds = descendantsOf(rows, [cut.id])
  }

  const kept = rows.filter((row) => !deleteIds.has(row.id))
  return {
    threadId,
    mode,
    turns: mode === 'turns' ? turns : null,
    hash: planHash({ threadId, mode, turns, rows }),
    totalRows: rows.length,
    totalTurns: allTurns.length,
    deleteIds: [...deleteIds].sort(),
    keptRows: kept.length,
    keptTurns: turnsOf(kept).length,
    clockStartBefore: clockStart(rows),
    clockStartAfter: clockStart(kept),
    removedTurns: allTurns
      .slice(mode === 'all' ? 0 : allTurns.length - turns)
      .map(describeTurn),
  }
}

function textOf(content) {
  if (!Array.isArray(content)) return ''
  return content
    .filter((part) => part && typeof part.text === 'string')
    .map((part) => part.text)
    .join('')
}

function describeTurn(turn) {
  return {
    questionId: turn.question.id,
    askedAt: new Date(turn.question.createdAt).toISOString(),
    questionChars: textOf(turn.question.content).length,
    answers: turn.answers.map((row) => ({
      id: row.id,
      status: row.lifecycleStatus,
      servedModelId: row.servedModelId ?? null,
      chars: textOf(row.content).length,
    })),
    preview: textOf(turn.question.content).replace(/\s+/g, ' ').slice(0, 60),
  }
}

// ---------------------------------------------------------------------------
// CLI

function parseArgs(argv) {
  const [command, ...rest] = argv
  const options = {}
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i]
    if (!arg.startsWith('--')) throw new Error(`Unexpected argument ${arg}`)
    const eq = arg.indexOf('=')
    if (eq > 2) {
      // --key=value also accepts values that start with "--".
      options[arg.slice(2, eq)] = arg.slice(eq + 1)
      continue
    }
    const key = arg.slice(2)
    if (['all', 'execute', 'preview'].includes(key)) options[key] = true
    else {
      const value = rest[i + 1]
      if (value === undefined || value.startsWith('--')) {
        throw new Error(`--${key} needs a value`)
      }
      options[key] = value
      i += 1
    }
  }
  return { command, options }
}

function requireUuid(options, key) {
  const value = options[key]
  if (!value || !UUID_PATTERN.test(value)) {
    throw new Error(`--${key} <uuid> is required`)
  }
  return value
}

async function loadPg() {
  const here = dirname(fileURLToPath(import.meta.url))
  try {
    return createRequire(join(here, '..', 'package.json'))('pg')
  } catch {
    return createRequire(import.meta.url)('pg')
  }
}

function insideGitCheckout(dir) {
  for (let d = resolve(dir); ; d = dirname(d)) {
    if (existsSync(join(d, '.git'))) return true
    if (dirname(d) === d) return false
  }
}

async function connect(options) {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set')
  if (!options['expect-db']) throw new Error('--expect-db <name> is required')
  const { Client } = await loadPg()
  const client = new Client({ connectionString: process.env.DATABASE_URL })
  await client.connect()
  const { rows } = await client.query('SELECT current_database() AS db')
  if (rows[0].db !== options['expect-db']) {
    await client.end()
    throw new Error(
      `Connected to ${rows[0].db}, expected ${options['expect-db']}. Nothing done.`
    )
  }
  return { client, db: rows[0].db }
}

async function loadExamBot(client, chatbotId) {
  const { rows } = await client.query(
    `SELECT b.id, b.name, b."courseId", c.name AS "courseName",
            c."isAssessmentEnabled"
       FROM "Chatbot" b JOIN "Course" c ON c.id = b."courseId"
      WHERE b.id = $1`,
    [chatbotId]
  )
  if (rows.length !== 1) throw new Error('Chatbot not found')
  if (!rows[0].isAssessmentEnabled) {
    throw new Error(
      "The chatbot's course is not an assessment course. Refused."
    )
  }
  return rows[0]
}

async function commandList(options) {
  const chatbotId = requireUuid(options, 'chatbot')
  const { client } = await connect(options)
  try {
    const bot = await loadExamBot(client, chatbotId)
    const { rows } = await client.query(
      `SELECT t.id AS "threadId", t."participantId", p.username,
              count(m.id)::int AS messages,
              count(m.id) FILTER (WHERE m.role = 'user')::int AS questions,
              count(m.id) FILTER (WHERE m."lifecycleStatus" = 'FAILED')::int AS failed,
              min(m."createdAt") FILTER (WHERE m.role = 'user') AS "firstQuestion",
              max(m."createdAt") AS "lastActivity"
         FROM "ChatThread" t
         JOIN "Participant" p ON p.id = t."participantId"
         LEFT JOIN "ChatMessage" m ON m."threadId" = t.id
        WHERE t."chatbotId" = $1
        GROUP BY t.id, p.username
        ORDER BY p.username`,
      [chatbotId]
    )
    console.log(`${bot.name} (${bot.courseName}): ${rows.length} conversations`)
    console.table(rows)
  } finally {
    await client.end()
  }
}

async function readThread(client, chatbotId, participantId) {
  const threads = await client.query(
    `SELECT * FROM "ChatThread" WHERE "chatbotId" = $1 AND "participantId" = $2`,
    [chatbotId, participantId]
  )
  if (threads.rows.length !== 1) {
    throw new Error(
      `Expected exactly one conversation for this student and bot, found ${threads.rows.length}. Refused.`
    )
  }
  const thread = threads.rows[0]
  const messages = await client.query(
    `SELECT * FROM "ChatMessage" WHERE "threadId" = $1
      ORDER BY "createdAt", id`,
    [thread.id]
  )
  return { thread, rows: messages.rows }
}

function printPlan(plan, { preview }) {
  console.log(`Plan hash: ${plan.hash}`)
  console.log(
    `Mode: ${plan.mode}${plan.turns ? ` (last ${plan.turns})` : ''}; ` +
      `deletes ${plan.deleteIds.length} of ${plan.totalRows} messages; ` +
      `turns ${plan.totalTurns} -> ${plan.keptTurns}`
  )
  console.log(
    `Meeting clock start: ${plan.clockStartBefore ?? 'not started'} -> ` +
      `${plan.clockStartAfter ?? 'restarts at the next question'}`
  )
  console.table(
    plan.removedTurns.map((turn) => ({
      askedAt: turn.askedAt,
      questionChars: turn.questionChars,
      answers: turn.answers
        .map((a) => `${a.status}/${a.servedModelId ?? '-'}/${a.chars}c`)
        .join(' '),
      ...(preview ? { preview: turn.preview } : {}),
    }))
  )
}

async function writeExclusive(path, text) {
  const handle = await open(path, 'wx', 0o600)
  try {
    await handle.writeFile(text)
    await handle.sync()
  } finally {
    await handle.close()
  }
}

async function commandReset(options) {
  const chatbotId = requireUuid(options, 'chatbot')
  const participantId = requireUuid(options, 'participant')
  let mode = null
  if (options.all) mode = 'all'
  else if (options.turns) mode = 'turns'
  if (!mode || (options.all && options.turns)) {
    throw new Error('Pass exactly one of --all or --turns <n>')
  }
  const turns = mode === 'turns' ? Number(options.turns) : null

  if (options.execute) {
    if (!options.confirm) {
      throw new Error('--execute needs --confirm <plan hash> from a dry run')
    }
    if (!options.reason || !options.operator) {
      throw new Error('--execute needs --reason "<text>" and --operator <name>')
    }
    if (!options['out-dir'] || !isAbsolute(options['out-dir'])) {
      throw new Error('--execute needs an absolute --out-dir')
    }
    if (insideGitCheckout(options['out-dir'])) {
      throw new Error(
        '--out-dir is inside a Git checkout. Use a private folder.'
      )
    }
  }

  const { client, db } = await connect(options)
  const production = /prod|prd/i.test(db)
  if (
    options.execute &&
    production &&
    process.env.KLICKER_ALLOW_PRODUCTION !== 'true'
  ) {
    await client.end()
    throw new Error('Production database: set KLICKER_ALLOW_PRODUCTION=true')
  }

  try {
    const bot = await loadExamBot(client, chatbotId)
    if (!options.execute) {
      const { thread, rows } = await readThread(
        client,
        chatbotId,
        participantId
      )
      const plan = buildPlan({ threadId: thread.id, rows, mode, turns })
      console.log(`DRY RUN on ${db}: ${bot.name} (${bot.courseName})`)
      console.log(`Thread ${thread.id}, participant ${participantId}`)
      printPlan(plan, options)
      console.log(
        `To execute, rerun with --execute --confirm ${plan.hash} ` +
          '--reason "..." --operator <name> --out-dir <private dir>'
      )
      return
    }

    await client.query('BEGIN')
    // Same lock key as claimAssessmentTurn, so no turn can start or be
    // stored while the reset reads, exports and deletes.
    const first = await readThread(client, chatbotId, participantId)
    await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [
      `chat-thread:${first.thread.id}`,
    ])
    const { thread, rows } = await readThread(client, chatbotId, participantId)
    const plan = buildPlan({ threadId: thread.id, rows, mode, turns })
    if (plan.hash !== options.confirm) {
      throw new Error(
        `The conversation changed since the dry run (plan ${plan.hash}, confirmed ${options.confirm}). Nothing deleted. Run the dry run again.`
      )
    }

    const attachments = await client.query(
      `SELECT * FROM "ChatAttachment" WHERE "messageId" = ANY($1::uuid[])
        ORDER BY "messageId", position`,
      [rows.map((row) => row.id)]
    )
    const credits = await client.query(
      `SELECT * FROM "ChatUsageCredits"
        WHERE "participantId" = $1 AND "chatbotId" = $2`,
      [participantId, chatbotId]
    )

    const at = new Date()
    const outDir = resolve(options['out-dir'])
    await mkdir(outDir, { recursive: true, mode: 0o700 })
    const stamp = at.toISOString().replace(/[:.]/g, '-')
    const exportPath = join(outDir, `reset-${stamp}-${thread.id}.json`)
    const audit = {
      at: at.toISOString(),
      database: db,
      operator: options.operator,
      osUser: userInfo().username,
      host: hostname(),
      reason: options.reason,
      chatbotId,
      chatbotName: bot.name,
      courseId: bot.courseId,
      participantId,
      threadId: thread.id,
      mode,
      turns,
      planHash: plan.hash,
      deletedMessages: plan.deleteIds.length,
      keptMessages: plan.keptRows,
      turnsBefore: plan.totalTurns,
      turnsAfter: plan.keptTurns,
      clockStartBefore: plan.clockStartBefore,
      clockStartAfter: plan.clockStartAfter,
    }
    const exported = JSON.stringify(
      {
        version: EXPORT_VERSION,
        audit,
        thread,
        meetingClockStart: plan.clockStartBefore,
        messages: rows.map((row) => ({
          ...row,
          removedByReset: plan.deleteIds.includes(row.id),
        })),
        attachments: attachments.rows,
        usageCredits: credits.rows[0] ?? null,
      },
      null,
      2
    )
    await writeExclusive(exportPath, exported)
    const written = await readFile(exportPath, 'utf8')
    if (written !== exported) throw new Error('Export readback mismatch')
    const exportSha256 = createHash('sha256').update(written).digest('hex')
    const auditPath = join(outDir, 'reset-audit.jsonl')
    await appendFile(
      auditPath,
      `${JSON.stringify({ ...audit, event: 'exported', exportPath, exportSha256 })}\n`,
      { mode: 0o600 }
    )

    // Attachments cascade with their message.
    const deleted = await client.query(
      `DELETE FROM "ChatMessage" WHERE "threadId" = $1 AND id = ANY($2::uuid[])`,
      [thread.id, plan.deleteIds]
    )
    if (deleted.rowCount !== plan.deleteIds.length) {
      throw new Error(
        `Deleted ${deleted.rowCount} rows, planned ${plan.deleteIds.length}. Rolled back.`
      )
    }
    const left = await client.query(
      `SELECT count(*)::int AS n FROM "ChatMessage" WHERE "threadId" = $1`,
      [thread.id]
    )
    if (left.rows[0].n !== plan.keptRows) {
      throw new Error(
        `${left.rows[0].n} rows left, planned ${plan.keptRows}. Rolled back.`
      )
    }
    await client.query('COMMIT')
    await appendFile(
      auditPath,
      `${JSON.stringify({ ...audit, event: 'committed', exportPath, exportSha256, committedAt: new Date().toISOString() })}\n`,
      { mode: 0o600 }
    )
    console.log(
      `Reset committed: ${plan.deleteIds.length} messages removed, ${plan.keptRows} kept.`
    )
    console.log(`Export: ${exportPath} (sha256 ${exportSha256})`)
    console.log(`Audit:  ${auditPath}`)
    console.log('Ask the student to reload the chat page.')
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    if (options.execute && options['out-dir']) {
      const outDir = resolve(options['out-dir'])
      await mkdir(outDir, { recursive: true, mode: 0o700 }).catch(() => {})
      await appendFile(
        join(outDir, 'reset-audit.jsonl'),
        `${JSON.stringify({ at: new Date().toISOString(), event: 'aborted', chatbotId, participantId, operator: options.operator, error: String(error.message ?? error) })}\n`,
        { mode: 0o600 }
      ).catch(() => {})
    }
    throw error
  } finally {
    await client.end()
  }
}

async function main() {
  const { command, options } = parseArgs(process.argv.slice(2))
  if (command === 'list') return commandList(options)
  if (command === 'reset') return commandReset(options)
  console.error(
    'Usage:\n' +
      '  list  --expect-db <db> --chatbot <uuid>\n' +
      '  reset --expect-db <db> --chatbot <uuid> --participant <uuid> (--all | --turns <n>) [--preview]\n' +
      '        [--execute --confirm <plan hash> --reason "<text>" --operator <name> --out-dir <abs dir>]'
  )
  process.exitCode = 2
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main().catch((error) => {
    console.error(`ERROR: ${error.message ?? error}`)
    process.exitCode = 1
  })
}
