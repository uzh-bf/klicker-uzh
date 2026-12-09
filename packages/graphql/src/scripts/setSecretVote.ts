// Marks an assessment live quiz as a secret vote (ADR 0058).
//
// Usage: tsx src/scripts/setSecretVote.ts <liveQuizId> [--label <label>] [--apply]
//
// Without --apply the script only reports whether the quiz qualifies. The
// flag can only be set while the quiz is still a draft that never ran, so the
// whole quiz runs under one storage rule.
//
// --label restricts the vote to the entries of the course's participant list
// that carry this label; --label "" lifts the restriction again. Without
// --label the restriction stays as it is (none for a new secret vote).

import { prisma } from '@klicker-uzh/prisma'
import * as DB from '@klicker-uzh/prisma/client'
import { normalizeInvitationLabel } from '../services/participantInvitations.js'

async function run(liveQuizId: string, apply: boolean, labelArg?: string) {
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

  const label =
    labelArg === undefined
      ? quiz.secretVoteLabel
      : normalizeInvitationLabel(labelArg) || null
  if (label) {
    const [onList, signedIn] = await Promise.all(
      [undefined, DB.InvitationStatus.ACCEPTED].map((status) =>
        prisma.participantInvitation.count({
          where: { courseId: quiz.courseId!, labels: { has: label }, status },
        })
      )
    )
    if (onList === 0) {
      console.error(`No entry of the participant list has the label "${label}"`)
      process.exitCode = 1
      return
    }
    console.log(
      `Label "${label}": ${onList} list entries, ${signedIn} of them signed in`
    )
  }

  if (quiz.isSecretVote && label === quiz.secretVoteLabel) {
    console.log('The quiz is already a secret vote with this restriction')
    return
  }
  if (!apply) {
    console.log('Eligible as a secret vote; rerun with --apply to set it')
    return
  }

  await prisma.liveQuiz.update({
    where: { id: liveQuizId, status: DB.PublicationStatus.DRAFT },
    data: { isSecretVote: true, secretVoteLabel: label },
  })
  console.log(
    label
      ? `The quiz is now a secret vote for the label "${label}"`
      : 'The quiz is now a secret vote for the whole course'
  )
}

const args = process.argv.slice(2)
const labelIndex = args.indexOf('--label')
const labelArg = labelIndex === -1 ? undefined : args[labelIndex + 1]
const [liveQuizId] = args
if (
  !liveQuizId ||
  liveQuizId.startsWith('--') ||
  (labelIndex !== -1 && (labelArg === undefined || labelArg === '--apply'))
) {
  console.error(
    'Usage: setSecretVote.ts <liveQuizId> [--label <label>] [--apply]'
  )
  process.exit(1)
}

await run(liveQuizId, args.includes('--apply'), labelArg).finally(() =>
  prisma.$disconnect()
)
