import { gql, useLazyQuery } from '@apollo/client'
import { useFeatureFlag } from '@klicker-uzh/feature-flags/react'
import ActivityArtifactFrame from '@klicker-uzh/shared-components/src/ActivityArtifactFrame'
import type {
  ArtifactAssignmentAnswer,
  HedgingExercise,
} from '@klicker-uzh/types'

const answersQuery = gql`
  query IndividualArtifactAnswers($i: Int!) {
    artifactAssignmentAnswers(instanceId: $i)
  }
`
type Submission = {
  receipt: number
  answer: ArtifactAssignmentAnswer
  starter: HedgingExercise
  url: string
  frameUrl: string | null
}
export default function ArtifactAssignmentEvaluation({
  instanceId,
  total,
}: {
  instanceId: number
  total: number
}) {
  const enabled = useFeatureFlag('activity-artifacts')
  const [load, { data, error, loading, variables }] = useLazyQuery<{
    artifactAssignmentAnswers: Submission[]
  }>(answersQuery, { fetchPolicy: 'no-cache' })
  return (
    <section className="space-y-3 overflow-auto p-4">
      <h2>Artifact assignment</h2>
      <p>
        {total} {total === 1 ? 'response' : 'responses'}
      </p>
      {enabled && (
        <div className="space-y-3 print:hidden">
          <button
            type="button"
            disabled={loading}
            onClick={() => load({ variables: { i: instanceId } })}
          >
            Review submitted work
          </button>
          {error && <p role="status">Individual responses are unavailable.</p>}
          {variables?.i === instanceId &&
            data?.artifactAssignmentAnswers.map(
              ({ receipt, answer, starter, url, frameUrl }) => (
                <article key={receipt} className="space-y-2 border-t pt-3">
                  <h3>Response {receipt}</h3>
                  <p>
                    Submitted revision <code>{answer.revisionId}</code>
                  </p>
                  {frameUrl && (
                    <div className="grid gap-3 md:grid-cols-2">
                      {[starter, answer.model].map((model, i) => (
                        <div key={i}>
                          <h4>{i ? 'Submitted model' : 'Assigned model'}</h4>
                          <ActivityArtifactFrame
                            frameUrl={frameUrl}
                            canonicalUrl={url}
                            title={i ? 'Submitted model' : 'Assigned model'}
                            exercise={model}
                            className="h-64 w-full"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                  <h4>Reflection or description</h4>
                  <p className="whitespace-pre-wrap">{answer.reflection}</p>
                  <h4>Student prompts</h4>
                  {answer.prompts.length ? (
                    <ol className="list-decimal pl-5">
                      {answer.prompts.map((prompt, i) => (
                        <li key={i}>{prompt}</li>
                      ))}
                    </ol>
                  ) : (
                    <p>Manual edit</p>
                  )}
                </article>
              )
            )}
        </div>
      )}
    </section>
  )
}
