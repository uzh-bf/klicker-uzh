// Shared Redis layout for secret-vote live quizzes (ADR 0058). The backend,
// the assessment response API, and the response worker must agree on these
// keys. All keys live in the assessment Redis and are scoped to one block
// execution, so a reset (which increments the execution) never mixes rounds.
//
// Participant sets are sorted sets whose members all have score 0: Redis then
// orders them lexically, so neither memory nor a dump preserves arrival order.

export const SECRET_VOTE_LOCK_SECONDS = 30

export function secretVoteKeys({
  liveQuizId,
  instanceId,
  execution,
}: {
  liveQuizId: string
  instanceId: number | string
  execution: number
}) {
  const prefix = `lq:${liveQuizId}:i:${instanceId}:sv:${execution}`
  return {
    // hash with `choiceCount`; present while the round can receive ballots
    meta: `${prefix}:meta`,
    // participants who may vote, frozen at block activation
    eligible: `${prefix}:eligible`,
    // participants whose ballot was handed to Hatchet
    voted: `${prefix}:voted`,
    // number of ballots handed to Hatchet (no identity)
    accepted: `${prefix}:accepted`,
    // set once the block is closing; no further ballot is accepted
    closed: `${prefix}:closed`,
    // short-lived per-participant lock while a submission is in flight
    lock: (participantId: string) => `${prefix}:lock:${participantId}`,
  }
}
