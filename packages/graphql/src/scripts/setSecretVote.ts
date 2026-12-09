// Marks an assessment live quiz as a secret vote (ADR 0058).
//
// Usage: tsx src/scripts/setSecretVote.ts <liveQuizId> [--apply]
//
// Without --apply the script only reports whether the quiz qualifies. The
// flag can only be set while the quiz is still a draft that never ran, so the
// whole quiz runs under one storage rule.

import { prisma } from '@klicker-uzh/prisma'
import * as DB from '@klicker-uzh/prisma/client'

async function run(liveQuizId: string, apply: boolean) {
  const quiz = await prisma.liveQuiz.findUnique({
    where: { id: liveQuizId },
    include: { blocks: { include: { elements: true } } },
  })
  if (!quiz) throw new Error('Live quiz not found')

  const problems = [
    !quiz.isAssessmentEnabled && 'the quiz is not an assessment quiz',
    !quiz.courseId && 'the quiz has no course',
    quiz.status !== DB.PublicationStatus.DRAFT && 'the quiz is not a draft',
    quiz.startedAt !== null && 'the quiz has run before',
    quiz.blocks.length === 0 && 'the quiz has no blocks',
    quiz.blocks.some((block) => block.timeLimit) && 'a block has a time limit',
    quiz.blocks.some((block) =>
      block.elements.some(
        (instance) => instance.elementType !== DB.ElementType.SC
      )
    ) && 'an element is not single choice',
  ].filter((problem): problem is string => typeof problem === 'string')

  if (problems.length > 0) {
    console.error(`Not eligible as a secret vote: ${problems.join('; ')}`)
    process.exitCode = 1
    return
  }
  if (quiz.isSecretVote) {
    console.log('The quiz is already a secret vote')
    return
  }
  if (!apply) {
    console.log('Eligible as a secret vote; rerun with --apply to set it')
    return
  }

  await prisma.liveQuiz.update({
    where: { id: liveQuizId, status: DB.PublicationStatus.DRAFT },
    data: { isSecretVote: true },
  })
  console.log('The quiz is now a secret vote')
}

const [liveQuizId, flag] = process.argv.slice(2)
if (!liveQuizId) {
  console.error('Usage: setSecretVote.ts <liveQuizId> [--apply]')
  process.exit(1)
}

await run(liveQuizId, flag === '--apply').finally(() => prisma.$disconnect())
