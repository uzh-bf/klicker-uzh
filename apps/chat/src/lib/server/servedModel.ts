// The model that actually answered a chat turn, as the gateway reports it.
// It differs from the requested registry model when LiteLLM fell back to
// another model or an Auto router picked a tier, so the stored conversation
// and the exam export show which model produced each answer.

const MAX_SERVED_MODEL_ID_LENGTH = 200

/** The part of an AI SDK step or stream result that names the response model. */
export type ServedModelSource =
  | { readonly response?: { readonly modelId?: string } }
  | null
  | undefined

/**
 * Reads the response model id of an AI SDK step or stream result. Returns
 * null when the provider reported none, so callers keep an earlier value.
 * The structural parameter type makes an SDK shape change fail the typecheck.
 */
export function readServedModelId(source: ServedModelSource): string | null {
  const modelId = source?.response?.modelId
  if (typeof modelId !== 'string') return null
  const trimmed = modelId.trim()
  if (!trimmed) return null
  return trimmed.slice(0, MAX_SERVED_MODEL_ID_LENGTH)
}
