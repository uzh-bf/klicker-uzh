import { ElementBlockErrorValues } from '../WizardLayout'

interface LiveQuizBlocksErrorProps {
  // a rule about the whole block reports a plain message
  errors: ElementBlockErrorValues | string
}

function LiveQuizBlocksError({ errors }: LiveQuizBlocksErrorProps) {
  if (typeof errors === 'string') return <div>{errors}</div>

  const uniqueErrors = Array.from(
    new Set([
      errors.timeLimit,
      typeof errors.elements === 'string' ? errors.elements : undefined,
      ...(typeof errors.elements !== 'string' && errors.elements
        ? [
            ...(errors.elements.flatMap((e) => e?.id) ?? []),
            ...(errors.elements.flatMap((e) => e?.type) ?? []),
            ...(errors.elements.flatMap((e) => e?.hasSampleSolution) ?? []),
          ]
        : []),
    ])
  )

  return (
    <ul className="list-inside list-disc">
      {uniqueErrors.filter(Boolean).map((error, ix) => (
        <li key={`error-${ix}`}>{error}</li>
      ))}
    </ul>
  )
}

export default LiveQuizBlocksError
