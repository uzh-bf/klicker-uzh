import type { NextRouter } from 'next/router'

export function isPublicLiveQuizEvaluationRoute(
  router: Pick<NextRouter, 'isReady' | 'pathname' | 'query'>
) {
  return (
    (router.pathname === '/quizzes/[id]/evaluation' &&
      (!router.isReady || router.query.hmac !== undefined)) ||
    // the escape-room projector opens on classroom screens without a login
    router.pathname === '/quizzes/[id]/escape-projector/[blockId]' ||
    router.pathname === '/courses/grading/groupActivity/[id]/escape-projector'
  )
}
