// Shared Redis layout for secret-vote live quizzes (ADR 0058). The backend,
// the assessment response API, and the response worker must agree on these
// keys. All keys live in the assessment Redis and are scoped to one block
// execution, so a reset (which increments the execution) never mixes rounds.
//
// Participant sets are sorted sets whose members all have score 0: Redis then
// orders them lexically, so neither memory nor a dump preserves arrival order.

export const SECRET_VOTE_LOCK_SECONDS = 30

// Hatchet event that carries an identity-free ballot to the response worker
export const SECRET_BALLOT_EVENT = 'response-received:secret-ballot'

// Constant stand-in for the Hatchet event ID in browser responses: the PWA
// requires a string, and the real ID would let a voter's receipt be matched
// to the stored event
export const SECRET_BALLOT_RECEIPT = 'secret-ballot'

// First key of the PostgreSQL advisory lock that serialises ballot inserts
// (shared) with the finalisation (exclusive); the second key is the instance
export const SECRET_VOTE_ADVISORY_LOCK = 58

// The finalisation starts once every in-flight submission has either marked
// its voter or lost its lock, and waits for outstanding ballots at most this
// long after the close
export const SECRET_VOTE_FINALISATION_DELAY_SECONDS =
  SECRET_VOTE_LOCK_SECONDS + 5
export const SECRET_VOTE_DRAIN_SECONDS = 5 * 60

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
