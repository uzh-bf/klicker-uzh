// The model that actually answered a chat turn, as the gateway reports it.
// It differs from the requested registry model when LiteLLM fell back to
// another model or an Auto router picked a tier, so the stored conversation
// and the exam export show which model produced each answer.

const MAX_SERVED_MODEL_ID_LENGTH = 200

/**
 * Reads the response model id of an AI SDK step or stream result. Returns
 * null when the provider reported none, so callers keep an earlier value.
 */
export function readServedModelId(source: unknown): string | null {
  if (!source || typeof source !== 'object') return null
  const response = (source as { response?: unknown }).response
  if (!response || typeof response !== 'object') return null
  const modelId = (response as { modelId?: unknown }).modelId
  if (typeof modelId !== 'string') return null
  const trimmed = modelId.trim()
  if (!trimmed) return null
  return trimmed.slice(0, MAX_SERVED_MODEL_ID_LENGTH)
}
