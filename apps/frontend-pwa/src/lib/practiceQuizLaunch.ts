type LaunchQuiz = {
  courseId: string
  mode: string
  isAssessmentEnabled: boolean
}

type LaunchDecision =
  | { kind: 'continue'; named: boolean }
  | { kind: 'redirect'; destination: string }
  | { kind: 'not-found' }

/** Only canonical quiz paths cross origins; never propagate student/LTI tokens. */
export function resolvePracticeQuizLaunch({
  quiz,
  courseId,
  isAssessmentApp,
  previewRequested,
  path,
  assessmentOrigin,
  practiceOrigin,
}: {
  quiz?: LaunchQuiz | null
  courseId: string
  isAssessmentApp: boolean
  previewRequested: boolean
  path: string
  assessmentOrigin?: string
  practiceOrigin?: string
}): LaunchDecision {
  if (quiz && quiz.courseId !== courseId) return { kind: 'not-found' }
  const named = quiz?.mode === 'ADAPTIVE' && Boolean(quiz.isAssessmentEnabled)
  // Preview is only a routing hint. GraphQL still authenticates the lecturer
  // and marks isPreview; a student cannot use this to obtain assessment data.
  const preview = previewRequested && !isAssessmentApp
  if (!preview && quiz && named !== isAssessmentApp) {
    const origin = named ? assessmentOrigin : practiceOrigin
    return origin
      ? { kind: 'redirect', destination: new URL(path, origin).toString() }
      : { kind: 'not-found' }
  }
  return { kind: 'continue', named: Boolean(named) }
}
