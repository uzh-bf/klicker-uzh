import assert from 'node:assert/strict'
import { test } from 'vitest'

import {
  activePath,
  buildPlan,
  clockStart,
  planHash,
  turnsOf,
} from './assessment-conversation-reset.mjs'

const T0 = Date.parse('2026-12-02T09:00:00Z')

/** A linear exam conversation; turn `failed` has a FAILED empty answer. */
function conversation(turnCount, { failed = null } = {}) {
  const rows = []
  let parentId = null
  for (let i = 1; i <= turnCount; i += 1) {
    const at = T0 + i * 60_000
    rows.push({
      id: `u${i}`,
      parentId,
      role: 'user',
      lifecycleStatus: 'COMPLETED',
      content: [{ type: 'text', text: `Question ${i}` }],
      createdAt: new Date(at),
      updatedAt: new Date(at),
    })
    rows.push({
      id: `a${i}`,
      parentId: `u${i}`,
      role: 'assistant',
      lifecycleStatus: i === failed ? 'FAILED' : 'COMPLETED',
      content: i === failed ? [] : [{ type: 'text', text: `Answer ${i}` }],
      servedModelId: 'gpt-6.1-sol',
      createdAt: new Date(at + 10_000),
      updatedAt: new Date(at + 10_000),
    })
    parentId = `a${i}`
  }
  return rows
}

const NOW = new Date(T0 + 3_600_000)

test('the active path follows the latest leaf like the assessment claim', () => {
  const rows = conversation(3)
  assert.deepEqual(
    activePath(rows).map((row) => row.id),
    ['u1', 'a1', 'u2', 'a2', 'u3', 'a3']
  )
  assert.equal(turnsOf(rows).length, 3)
})

test('--turns removes the last questions with everything after them', () => {
  const rows = conversation(5, { failed: 4 })
  const plan = buildPlan({
    threadId: 't',
    rows,
    mode: 'turns',
    turns: 2,
    now: NOW,
  })
  // Sorted only for stable output; the delete is one id = ANY(...) statement.
  assert.deepEqual(plan.deleteIds, ['a4', 'a5', 'u4', 'u5'])
  assert.equal(plan.keptTurns, 3)
  assert.equal(plan.removedTurns[0].answers[0].status, 'FAILED')
  // The first question stays, so the meeting clock keeps its start.
  assert.equal(plan.clockStartBefore, new Date(T0 + 60_000).toISOString())
  assert.equal(plan.clockStartAfter, plan.clockStartBefore)
  assert.equal(clockStart(rows), plan.clockStartBefore)
})

test('--all removes every message and restarts the clock', () => {
  const rows = conversation(2)
  const plan = buildPlan({ threadId: 't', rows, mode: 'all', now: NOW })
  assert.equal(plan.deleteIds.length, 4)
  assert.equal(plan.keptRows, 0)
  assert.equal(plan.clockStartBefore, new Date(T0 + 60_000).toISOString())
  assert.equal(plan.clockStartAfter, null)
})

test('--turns equal to all turns clears the conversation like --all', () => {
  const rows = conversation(3)
  const plan = buildPlan({
    threadId: 't',
    rows,
    mode: 'turns',
    turns: 3,
    now: NOW,
  })
  assert.equal(plan.keptRows, 0)
  assert.equal(plan.clockStartAfter, null)
})

test('a branched conversation follows the newest leaf', () => {
  const rows = [
    ...conversation(2),
    {
      id: 'b2',
      parentId: 'u2',
      role: 'assistant',
      lifecycleStatus: 'COMPLETED',
      content: [{ type: 'text', text: 'Other answer' }],
      createdAt: new Date(T0 + 3 * 60_000),
      updatedAt: new Date(T0 + 3 * 60_000),
    },
  ]
  assert.deepEqual(
    activePath(rows).map((row) => row.id),
    ['u1', 'a1', 'u2', 'b2']
  )
  const plan = buildPlan({
    threadId: 't',
    rows,
    mode: 'turns',
    turns: 1,
    now: NOW,
  })
  // Both answers hang below the removed question.
  assert.deepEqual(plan.deleteIds, ['a2', 'b2', 'u2'])
})

test('rejects zero turns', () => {
  assert.throws(
    () =>
      buildPlan({
        threadId: 't',
        rows: conversation(2),
        mode: 'turns',
        turns: 0,
        now: NOW,
      }),
    /positive integer/
  )
})

test('rejects more turns than the conversation has', () => {
  assert.throws(
    () =>
      buildPlan({
        threadId: 't',
        rows: conversation(2),
        mode: 'turns',
        turns: 3,
        now: NOW,
      }),
    /exceeds the 2 turns/
  )
})

test('refuses while an answer is being generated', () => {
  const rows = conversation(1)
  rows.push({
    id: 'u2',
    parentId: 'a1',
    role: 'user',
    lifecycleStatus: 'COMPLETED',
    content: [],
    createdAt: new Date(NOW.getTime() - 20_000),
    updatedAt: new Date(NOW.getTime() - 20_000),
  })
  rows.push({
    id: 'a2',
    parentId: 'u2',
    role: 'assistant',
    lifecycleStatus: 'IN_PROGRESS',
    content: [],
    createdAt: new Date(NOW.getTime() - 10_000),
    updatedAt: new Date(NOW.getTime() - 10_000),
  })
  assert.throws(
    () => buildPlan({ threadId: 't', rows, mode: 'all', now: NOW }),
    /being generated/
  )
})

test('an answer abandoned for longer than the bound no longer blocks', () => {
  const rows = conversation(2)
  rows.push({
    id: 'u3',
    parentId: 'a2',
    role: 'user',
    lifecycleStatus: 'COMPLETED',
    content: [],
    createdAt: new Date(NOW.getTime() - 180_000),
    updatedAt: new Date(NOW.getTime() - 180_000),
  })
  rows.push({
    id: 'a3',
    parentId: 'u3',
    role: 'assistant',
    lifecycleStatus: 'IN_PROGRESS',
    content: [],
    createdAt: new Date(NOW.getTime() - 170_000),
    updatedAt: new Date(NOW.getTime() - 170_000),
  })
  assert.doesNotThrow(() =>
    buildPlan({ threadId: 't', rows, mode: 'all', now: NOW })
  )
})

test('the plan hash changes when any row or the request changes', () => {
  const rows = conversation(2)
  const base = planHash({ threadId: 't', mode: 'turns', turns: 1, rows })
  // Identical inputs reproduce the confirm hash, in any row order.
  assert.equal(
    base,
    planHash({
      threadId: 't',
      mode: 'turns',
      turns: 1,
      rows: [...rows].reverse(),
    })
  )
  assert.notEqual(
    base,
    planHash({ threadId: 't', mode: 'turns', turns: 2, rows })
  )
  const changed = rows.map((row) =>
    row.id === 'a2' ? { ...row, updatedAt: new Date(NOW) } : row
  )
  assert.notEqual(
    base,
    planHash({ threadId: 't', mode: 'turns', turns: 1, rows: changed })
  )
  const grown = [...rows, ...conversation(3).slice(4)]
  assert.notEqual(
    base,
    planHash({ threadId: 't', mode: 'turns', turns: 1, rows: grown })
  )
  const settled = rows.map((row) =>
    row.id === 'a2' ? { ...row, lifecycleStatus: 'FAILED' } : row
  )
  assert.notEqual(
    base,
    planHash({ threadId: 't', mode: 'turns', turns: 1, rows: settled })
  )
})
