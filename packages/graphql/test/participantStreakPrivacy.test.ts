import { UserRole } from '@klicker-uzh/prisma/client'
import type { GraphQLObjectType } from 'graphql'
import { describe, expect, it } from 'vitest'
import { schema } from '@/index.js'

const studyStreak = { currentWeeks: 4 }
const participation = {
  participantId: 'participant-id',
  courseId: 'course-id',
  loadStudyStreak: async () => studyStreak,
}

async function resolveStudyStreak(user?: { role: UserRole; sub: string }) {
  const participationType = schema.getType('Participation') as GraphQLObjectType

  return await participationType.getFields()['studyStreak']!.resolve!(
    participation,
    {},
    { user, prisma: {} },
    {} as never
  )
}

describe('Participation study streak privacy', () => {
  it('resolves to null for everyone but the owning participant', async () => {
    for (const user of [
      undefined,
      { role: UserRole.USER, sub: 'lecturer-id' },
      { role: UserRole.USER, sub: participation.participantId },
      { role: UserRole.PARTICIPANT, sub: 'other-participant-id' },
    ]) {
      await expect(resolveStudyStreak(user)).resolves.toBeNull()
    }
  })

  it('resolves for the owning participant', async () => {
    await expect(
      resolveStudyStreak({
        role: UserRole.PARTICIPANT,
        sub: participation.participantId,
      })
    ).resolves.toEqual(studyStreak)
  })
})
