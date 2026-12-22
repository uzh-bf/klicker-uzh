export const READ_ARTIFACT_TOOL_NAME = 'read_artifact'
export const CHANGE_ARTIFACT_TOOL_NAME = 'change_artifact'

export type ChangeArtifactResult =
  | { kind: 'artifact-updated'; courseArtifactId: string; version: number }
  | { kind: 'artifact-refused'; reason: string }

export function asChangeArtifactResult(
  value: unknown
): ChangeArtifactResult | null {
  if (typeof value !== 'object' || value === null) return null
  const result = value as Partial<
    Record<'kind' | 'courseArtifactId' | 'version' | 'reason', unknown>
  >
  if (
    result.kind === 'artifact-updated' &&
    typeof result.courseArtifactId === 'string' &&
    typeof result.version === 'number'
  )
    return result as ChangeArtifactResult
  if (result.kind === 'artifact-refused' && typeof result.reason === 'string')
    return result as ChangeArtifactResult
  return null
}
