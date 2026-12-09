import { randomUUID } from 'node:crypto'
import {
  createDisposableTestPrismaClient,
  requireDisposableDatabase,
} from '@klicker-uzh/prisma'
import * as DB from '@klicker-uzh/prisma/client'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import type { Context } from '../src/lib/context.js'
import { getLiveQuizEligibility } from '../src/services/liveQuizEligibility.js'

// Self-service list pre-check for assessment live quizzes, against a
// disposable PostgreSQL database with synthetic data only.
describe.runIf(Boolean(process.env.DATABASE_URL))(
  'live quiz eligibility pre-check',
  () => {
    let prisma: DB.PrismaClient
    const userIds: string[] = []
    const participantIds: string[] = []

    beforeAll(async () => {
      prisma = await createDisposableTestPrismaClient(process.env.DATABASE_URL!)
      await requireDisposableDatabase(prisma)
    })

    afterEach(async () => {
      await prisma.user.deleteMany({ where: { id: { in: userIds } } })
      await prisma.participant.deleteMany({
        where: { id: { in: participantIds } },
      })
      userIds.length = 0
      participantIds.length = 0
    })

    afterAll(async () => {
      await prisma?.$disconnect()
    })

    async function createFixture({
      status = DB.PublicationStatus.SCHEDULED,
      isAssessmentEnabled = true,
      enrolled = true,
      secretVoteLabel = null,
      listLabels,
    }: {
      status?: DB.PublicationStatus
      isAssessmentEnabled?: boolean
      enrolled?: boolean
      secretVoteLabel?: string | null
      // labels of the participant's accepted list entry; none without it
      listLabels?: string[]
    } = {}) {
      const ownerId = randomUUID()
      const courseId = randomUUID()
      const quizId = randomUUID()
      const participantId = randomUUID()
      userIds.push(ownerId)
      participantIds.push(participantId)

      await prisma.user.create({
        data: {
          id: ownerId,
          email: `${ownerId}@example.org`,
          shortname: `elig-${ownerId.slice(0, 8)}`,
        },
      })
      await prisma.course.create({
        data: {
          id: courseId,
          ownerId,
          name: `Synthetic course ${courseId}`,
          displayName: 'Synthetic course',
          startDate: new Date('2026-01-01T00:00:00.000Z'),
          endDate: new Date('2026-12-31T23:59:59.000Z'),
          groupDeadlineDate: new Date('2026-06-30T23:59:59.000Z'),
          authType: DB.CourseAuthType.SSO,
          isAssessmentEnabled,
        },
      })
      await prisma.liveQuiz.create({
        data: {
          id: quizId,
          ownerId,
          courseId,
          name: `Synthetic quiz ${quizId}`,
          displayName: 'Synthetic faculty vote',
          status,
          isAssessmentEnabled,
          pinCode: isAssessmentEnabled ? 'ABC123' : null,
          isSecretVote: secretVoteLabel !== null,
          secretVoteLabel,
        },
      })
      await prisma.participant.create({
        data: {
          id: participantId,
          username: `elig-${participantId}`,
          password: '',
          accounts: {
            create: [
              {
                ssoId: `affiliation-${participantId}`,
                ssoType: 'uzh.ch',
                ssoEmail: 'synthetic.voter@df.uzh.ch',
                type: 'affiliation',
                isVerified: true,
              },
              {
                ssoId: `unverified-${participantId}`,
                ssoType: 'other.ch',
                ssoEmail: 'synthetic.voter@other.ch',
                type: 'affiliation',
                isVerified: false,
              },
            ],
          },
        },
      })
      if (enrolled) {
        await prisma.participation.create({
          data: { courseId, participantId, isActive: false },
        })
      }
      if (listLabels) {
        await prisma.participantInvitation.create({
          data: {
            courseId,
            participantId,
            email: 'synthetic.voter@df.uzh.ch',
            status: DB.InvitationStatus.ACCEPTED,
            labels: listLabels,
          },
        })
      }

      const context = (user?: Partial<NonNullable<Context['user']>>) =>
        ({
          prisma,
          user: {
            sub: participantId,
            role: DB.UserRole.PARTICIPANT,
            scope: DB.UserLoginScope.EDUID,
            ...user,
          },
        }) as unknown as Context

      return { quizId, context }
    }

    it('confirms an enrolled participant before the quiz starts', async () => {
      const { quizId, context } = await createFixture()

      expect(await getLiveQuizEligibility({ id: quizId }, context())).toEqual({
        status: 'ELIGIBLE',
        displayName: 'Synthetic faculty vote',
        quizStatus: 'NOT_STARTED',
        checkedEmails: ['synthetic.voter@df.uzh.ch'],
      })
    })

    it.each([
      [DB.PublicationStatus.PUBLISHED, 'RUNNING'],
      [DB.PublicationStatus.ENDED, 'ENDED'],
    ])('reports a %s quiz as %s', async (status, quizStatus) => {
      const { quizId, context } = await createFixture({ status })
      expect(
        (await getLiveQuizEligibility({ id: quizId }, context()))?.quizStatus
      ).toBe(quizStatus)
    })

    it('tells a participant who is not on the list only their own checked addresses', async () => {
      const { quizId, context } = await createFixture({ enrolled: false })

      expect(await getLiveQuizEligibility({ id: quizId }, context())).toEqual({
        status: 'NOT_ELIGIBLE',
        displayName: null,
        quizStatus: null,
        checkedEmails: ['synthetic.voter@df.uzh.ch'],
      })
    })

    it('confirms a participant who carries the label of a restricted vote', async () => {
      const { quizId, context } = await createFixture({
        secretVoteLabel: 'committee',
        listLabels: ['committee', 'professors'],
      })

      expect(
        (await getLiveQuizEligibility({ id: quizId }, context()))?.status
      ).toBe('ELIGIBLE')
    })

    it.each([
      ['another label', ['professors']],
      ['no label', []],
      ['no list entry', undefined],
    ])('tells a course participant with %s that a restricted vote is for another group', async (_label, listLabels) => {
      const { quizId, context } = await createFixture({
        secretVoteLabel: 'committee',
        listLabels,
      })

      expect(await getLiveQuizEligibility({ id: quizId }, context())).toEqual({
        status: 'NOT_IN_GROUP',
        displayName: 'Synthetic faculty vote',
        quizStatus: 'NOT_STARTED',
        checkedEmails: ['synthetic.voter@df.uzh.ch'],
      })
    })

    it.each([
      ['an anonymous visitor', { sub: undefined }],
      ['a lecturer', { role: DB.UserRole.USER }],
      [
        'a participant without Edu-ID',
        { scope: DB.UserLoginScope.FULL_ACCESS },
      ],
    ])('asks %s to sign in with Edu-ID', async (_label, user) => {
      const { quizId, context } = await createFixture()
      await expect(
        getLiveQuizEligibility({ id: quizId }, context(user))
      ).rejects.toThrow('UNAUTHORIZED_ASSESSMENT')
    })

    it('answers nothing for an unknown or non-assessment quiz', async () => {
      const { context } = await createFixture()
      expect(
        await getLiveQuizEligibility({ id: randomUUID() }, context())
      ).toBeNull()

      const plain = await createFixture({ isAssessmentEnabled: false })
      expect(
        await getLiveQuizEligibility({ id: plain.quizId }, plain.context())
      ).toBeNull()
    })
  }
)
