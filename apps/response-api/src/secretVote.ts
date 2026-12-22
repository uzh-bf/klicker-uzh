import { randomUUID } from 'node:crypto'
import type { SecretBallotCommand } from '@klicker-uzh/types'
import {
  SECRET_BALLOT_EVENT,
  SECRET_VOTE_LOCK_SECONDS,
  secretVoteKeys,
} from '@klicker-uzh/util'

// Voter mark of secret-vote live quizzes (ADR 0058). The assessment Redis
// records who voted; the ballot travels to Hatchet without identity. No
// value written here or pushed to Hatchet relates the two.

export type SecretVoteRedis = {
  eval(
    script: string,
    numKeys: number,
    ...args: (string | number)[]
  ): Promise<unknown>
}

export type SecretBallotOutcome =
  | 'accepted'
  | 'accepted_unmarked'
  | 'already_voted'
  | 'not_allowed'
  | 'invalid_choice'
  | 'busy'
  | 'transport_failed'

// Steps 1 to 4: reject a closed or unknown round, an ineligible participant, a
// second vote, a choice out of range, or a concurrent submission; otherwise
// take the in-flight lock. KEYS: meta, eligible, voted, closed, lock. ARGV:
// participant ID, choice, lock token, lock seconds.
const CLAIM_SCRIPT = `
local choiceCount = redis.call('HGET', KEYS[1], 'choiceCount')
if not choiceCount or redis.call('EXISTS', KEYS[4]) == 1 then
  return 'not_allowed'
end
if not redis.call('ZSCORE', KEYS[2], ARGV[1]) then
  return 'not_allowed'
end
if redis.call('ZSCORE', KEYS[3], ARGV[1]) then
  return 'already_voted'
end
if tonumber(ARGV[2]) >= tonumber(choiceCount) then
  return 'invalid_choice'
end
if not redis.call('SET', KEYS[5], ARGV[3], 'NX', 'EX', ARGV[4]) then
  return 'busy'
end
return 'claimed'
`

// Step 5: after Hatchet holds the ballot, mark the voter, count the ballot
// without identity, and release the own lock. A finalised round (no meta) is
// left alone so no key outlives it, and a resent command counts once.
// KEYS: meta, voted, accepted, lock. ARGV: participant ID, lock token.
const CONFIRM_SCRIPT = `
if redis.call('EXISTS', KEYS[1]) == 1 and
  redis.call('ZADD', KEYS[2], 0, ARGV[1]) == 1 then
  redis.call('INCR', KEYS[3])
end
if redis.call('GET', KEYS[4]) == ARGV[2] then
  redis.call('DEL', KEYS[4])
end
return 1
`

// Step 6: a failed push releases the own lock so the participant can retry.
// KEYS: lock. ARGV: lock token.
const RELEASE_SCRIPT = `
if redis.call('GET', KEYS[1]) == ARGV[1] then
  redis.call('DEL', KEYS[1])
end
return 1
`

// Returns the single selected choice of an SC response, or null. The PWA sends
// one entry per displayed choice and flags the selected one; anything
// ambiguous is rejected instead of guessed.
export function parseSecretChoice(response: unknown): number | null {
  if (typeof response !== 'object' || response === null) return null
  const choices = (response as { choices?: unknown }).choices
  if (!Array.isArray(choices)) return null

  const seen = new Set<number>()
  const selected: number[] = []
  for (const choice of choices) {
    if (typeof choice !== 'object' || choice === null) return null
    const { ix, selected: isSelected } = choice as Record<string, unknown>
    if (
      typeof ix !== 'number' ||
      !Number.isSafeInteger(ix) ||
      ix < 0 ||
      typeof isSelected !== 'boolean' ||
      seen.has(ix)
    ) {
      return null
    }
    seen.add(ix)
    if (isSelected) selected.push(ix)
  }
  return selected.length === 1 ? selected[0]! : null
}

export async function submitSecretBallot({
  redis,
  pushEvent,
  participantId,
  ballot,
}: {
  redis: SecretVoteRedis
  pushEvent: (name: string, payload: SecretBallotCommand) => Promise<unknown>
  participantId: string
  ballot: SecretBallotCommand
}): Promise<SecretBallotOutcome> {
  const keys = secretVoteKeys({
    liveQuizId: ballot.liveQuizId,
    instanceId: ballot.instanceId,
    execution: ballot.blockExecution,
  })
  const lockKey = keys.lock(participantId)
  const lockToken = randomUUID()

  const claim = await redis.eval(
    CLAIM_SCRIPT,
    5,
    keys.meta,
    keys.eligible,
    keys.voted,
    keys.closed,
    lockKey,
    participantId,
    ballot.choice,
    lockToken,
    SECRET_VOTE_LOCK_SECONDS
  )
  if (claim !== 'claimed') return claim as SecretBallotOutcome

  try {
    // the command is rebuilt field by field so nothing else can travel along
    await pushEvent(SECRET_BALLOT_EVENT, {
      liveQuizId: ballot.liveQuizId,
      instanceId: ballot.instanceId,
      blockExecution: ballot.blockExecution,
      choice: ballot.choice,
      submissionId: ballot.submissionId,
    })
  } catch {
    await redis.eval(RELEASE_SCRIPT, 1, lockKey, lockToken).catch(() => {})
    return 'transport_failed'
  }

  // Hatchet holds the ballot, so it counts even if the mark fails: the lock
  // then expires and the counts show the difference (ADR 0058)
  try {
    await redis.eval(
      CONFIRM_SCRIPT,
      4,
      keys.meta,
      keys.voted,
      keys.accepted,
      lockKey,
      participantId,
      lockToken
    )
  } catch {
    return 'accepted_unmarked'
  }
  return 'accepted'
}
