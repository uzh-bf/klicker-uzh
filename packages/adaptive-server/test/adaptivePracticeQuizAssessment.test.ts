import { testCleanup } from '@klicker-uzh/adaptive-test-host/helpers'
import {
  deletePracticeQuiz,
  manipulatePracticeQuiz,
  publishPracticeQuiz,
  unpublishPracticeQuiz,
} from '@klicker-uzh/adaptive-test-host/services/practiceQuizzes'
import { prisma } from '@klicker-uzh/prisma'
import * as DB from '@klicker-uzh/prisma/client'
import { afterAll, beforeEach, describe, expect, vi } from 'vitest'
import { sweepExpiredAdaptiveAssessmentAttempts } from '../src/services/adaptivePracticeQuizAssessmentResults.js'
import {
  abandonAdaptivePracticeQuizAttempt,
  finalizeExpiredAdaptivePracticeQuizAttempts,
  getAdaptivePracticeQuizAssessmentResults,
  getAdaptivePracticeQuizAttemptDiagnostics,
  getAdaptivePracticeQuizCourseAssessment,
  getAdaptivePracticeQuizCourseAssessmentStudent,
  getAdaptivePracticeQuizResult,
  getAdaptivePracticeQuizState,
  getStudentAdaptiveAssessmentQuizzes,
  restartAdaptivePracticeQuizAttempt,
  resumeAdaptivePracticeQuizAttempt,
  startAdaptivePracticeQuizAttempt as startRaw,
  submitAdaptivePracticeQuizResponse,
} from '../src/services/adaptivePracticeQuizzes.js'
import { selectFirstExposureRows } from '../src/services/competenceTreeCalibrationExportWorker.js'
import { itWithAdaptiveEngine } from './adaptiveEngineTestEnv.js'
import {
  createAdaptiveQuiz,
  createCourse,
  createTreeFixture,
  contextFor as lecturerContextFor,
} from './adaptivePracticeQuizConfigTestSupport.js'
import {
  contextFor,
  createRuntimeFixture,
} from './adaptivePracticeQuizRuntimeTestSupport.js'

const SINGLE_ATTEMPT = {
  extensions: { code: 'ADAPTIVE_ASSESSMENT_SINGLE_ATTEMPT' },
}

const lecturer = (userId: string) =>
  lecturerContextFor(userId, vi.fn(), vi.fn())
const student = (participantId: string) => {
  const ctx = contextFor(participantId, DB.UserRole.PARTICIPANT)
  ctx.user.scope = DB.UserLoginScope.EDUID
  return ctx
}

async function startAdaptivePracticeQuizAttempt(
  { practiceQuizId }: { practiceQuizId: string },
  ctx: ReturnType<typeof student>
) {
  const quiz = await prisma.practiceQuiz.findUniqueOrThrow({
    where: { id: practiceQuizId },
    select: { isAssessmentEnabled: true },
  })
  const publication = quiz.isAssessmentEnabled
    ? await prisma.practiceQuizAdaptivePublication.findFirstOrThrow({
        where: {
          config: { practiceQuizId },
          sealedAt: { not: null },
          supersededAt: null,
          unpublishedAt: null,
        },
        orderBy: { version: 'desc' },
      })
    : null
  return startRaw(
    { practiceQuizId, assessmentPublicationId: publication?.id },
    ctx
  )
}

async function createStudent(
  courseId: string,
  username: string,
  { invited = true }: { invited?: boolean } = {}
) {
  const participant = await prisma.participant.create({
    data: { username, password: 'test', email: `${username}@example.com` },
  })
  await prisma.participation.create({
    data: {
      courseId,
      participantId: participant.id,
      // Leaderboard opt-in only; must not matter for assessment access.
      isActive: false,
      assessmentGivenName: 'Given',
      assessmentSurname: username,
      assessmentMatriculationNumber: `00-${username}`,
    },
  })
  if (invited) {
    await prisma.participantInvitation.create({
      data: {
        courseId,
        participantId: participant.id,
        email: `${username}@example.com`,
        status: DB.InvitationStatus.ACCEPTED,
        acceptedAt: new Date(),
      },
    })
  }
  return participant.id
}

async function createOwner() {
  return await prisma.user.create({
    data: {
      email: `owner-${crypto.randomUUID()}@example.com`,
      shortname: `owner-${crypto.randomUUID()}`,
    },
  })
}

async function setAssessmentCourse(courseId: string, enabled: boolean) {
  await prisma.course.update({
    where: { id: courseId },
    data: {
      isAssessmentEnabled: enabled,
      // Assessment courses require SSO accounts, which have no course PIN
      // (database constraints).
      ...(enabled ? { authType: DB.CourseAuthType.SSO, pinCode: null } : {}),
    },
  })
}

async function grantCourse(
  courseId: string,
  userId: string,
  permissionLevel: DB.PermissionLevel
) {
  await prisma.derivedPermission.upsert({
    where: { courseId_userId: { courseId, userId } },
    create: { courseId, userId, permissionLevel },
    update: { permissionLevel },
  })
}

/** A published quiz in an assessment course, created the way the UI does. */
async function createAssessmentFixture() {
  const owner = await createOwner()
  const course = await createCourse(owner.id)
  await setAssessmentCourse(course.id, true)
  await grantCourse(course.id, owner.id, DB.PermissionLevel.OWNER)
  const ownerCtx = lecturer(owner.id)
  const fixture = await createTreeFixture(course.id, ownerCtx)
  const quiz = await createAdaptiveQuiz({
    courseId: course.id,
    fixture,
    ctx: ownerCtx,
    totalQuestionCap: 6,
  })
  await publishPracticeQuiz({ id: quiz.id }, ownerCtx)
  return { ownerCtx, courseId: course.id, quizId: quiz.id, fixture, quiz }
}

async function finishAttempt(quizId: string, participantId: string) {
  const ctx = student(participantId)
  let state = await startAdaptivePracticeQuizAttempt(
    { practiceQuizId: quizId },
    ctx
  )
  while (state.servedItem) {
    state = await submitAdaptivePracticeQuizResponse(
      {
        attemptId: state.attemptId,
        servedItemId: state.servedItem.poolItemId,
        response: { numericalResponse: '0' },
        elapsedSeconds: 1,
      },
      ctx
    )
  }
  return state
}

describe('adaptive practice quizzes in assessment mode', () => {
  beforeEach(async () => {
    await testCleanup(prisma)
  })

  afterAll(async () => {
    await testCleanup(prisma)
    await prisma.$disconnect()
  })

  describe('mode', () => {
    itWithAdaptiveEngine(
      'follows the course and forces a single attempt',
      async () => {
        const owner = await createOwner()
        const course = await createCourse(owner.id)
        const ctx = lecturer(owner.id)
        const fixture = await createTreeFixture(course.id, ctx)

        const normal = await createAdaptiveQuiz({
          courseId: course.id,
          fixture,
          ctx,
          name: 'normal',
        })
        expect(normal.isAssessmentEnabled).toBe(false)

        await setAssessmentCourse(course.id, true)
        const assessment = await createAdaptiveQuiz({
          courseId: course.id,
          fixture,
          ctx,
          name: 'assessment',
        })
        expect(assessment.isAssessmentEnabled).toBe(true)
        await expect(
          prisma.practiceQuizAdaptiveConfig.findUniqueOrThrow({
            where: { practiceQuizId: assessment.id },
          })
        ).resolves.toMatchObject({ attemptSelectionPolicy: 'FIRST_COMPLETED' })
      }
    )

    itWithAdaptiveEngine(
      'rejects research quizzes in an assessment course',
      async () => {
        const owner = await createOwner()
        const course = await createCourse(owner.id)
        await setAssessmentCourse(course.id, true)
        const ctx = lecturer(owner.id)
        const fixture = await createTreeFixture(course.id, ctx)
        await expect(
          createAdaptiveQuiz({
            courseId: course.id,
            fixture,
            ctx,
            preset: DB.AdaptivePracticeQuizPreset.RESEARCH,
          })
        ).rejects.toMatchObject({
          extensions: { code: 'ADAPTIVE_ASSESSMENT_CONFIG_UNSUPPORTED' },
        })
        await expect(prisma.practiceQuiz.count()).resolves.toBe(0)
      }
    )

    // Fails if practice quizzes are blocked in assessment courses without an
    // exception for adaptive quizzes.
    itWithAdaptiveEngine(
      'picks up a changed course on publication',
      async () => {
        const owner = await createOwner()
        const course = await createCourse(owner.id)
        const ctx = lecturer(owner.id)
        const fixture = await createTreeFixture(course.id, ctx)
        const quiz = await createAdaptiveQuiz({
          courseId: course.id,
          fixture,
          ctx,
        })
        await setAssessmentCourse(course.id, true)

        const published = await publishPracticeQuiz({ id: quiz.id }, ctx)
        expect(published).toMatchObject({
          isAssessmentEnabled: true,
          status: DB.PublicationStatus.PUBLISHED,
        })
        await expect(
          prisma.practiceQuizAdaptivePublication.findFirstOrThrow({
            where: { config: { practiceQuizId: quiz.id } },
          })
        ).resolves.toMatchObject({ retakePolicy: 'FIRST_COMPLETED' })
      }
    )

    itWithAdaptiveEngine(
      'never names an attempt that was given anonymously',
      async () => {
        const owner = await createOwner()
        const course = await createCourse(owner.id)
        await grantCourse(course.id, owner.id, DB.PermissionLevel.OWNER)
        const ctx = lecturer(owner.id)
        const fixture = await createTreeFixture(course.id, ctx)
        const quiz = await createAdaptiveQuiz({
          courseId: course.id,
          fixture,
          ctx,
          totalQuestionCap: 6,
        })
        await publishPracticeQuiz({ id: quiz.id }, ctx)
        const participantId = await createStudent(course.id, 'anonymous')
        await finishAttempt(quiz.id, participantId)

        await setAssessmentCourse(course.id, true)
        await unpublishPracticeQuiz({ id: quiz.id }, ctx)
        const renamed = await manipulatePracticeQuiz(
          {
            id: quiz.id,
            name: 'renamed',
            displayName: 'renamed',
            stacks: [],
            courseId: course.id,
            multiplier: 0,
            order: DB.ElementOrderType.SEQUENTIAL,
            resetTimeDays: 6,
          },
          ctx
        )
        expect(renamed).toMatchObject({
          name: 'renamed',
          isAssessmentEnabled: false,
        })
        const republished = await publishPracticeQuiz({ id: quiz.id }, ctx)
        expect(republished!.isAssessmentEnabled).toBe(false)
        await expect(
          getAdaptivePracticeQuizAssessmentResults(
            { practiceQuizId: quiz.id },
            ctx
          )
        ).resolves.toBeNull()
      }
    )

    itWithAdaptiveEngine(
      'keeps assessment mode when the course setting is removed after an attempt',
      async () => {
        const { ownerCtx, courseId, quizId } = await createAssessmentFixture()
        const participantId = await createStudent(courseId, 'started')
        await startAdaptivePracticeQuizAttempt(
          { practiceQuizId: quizId },
          student(participantId)
        )
        await setAssessmentCourse(courseId, false)
        await expect(
          publishPracticeQuiz({ id: quizId }, ownerCtx)
        ).resolves.toMatchObject({ isAssessmentEnabled: true })
        await expect(
          unpublishPracticeQuiz({ id: quizId }, ownerCtx)
        ).rejects.toMatchObject({
          extensions: { code: 'ADAPTIVE_ASSESSMENT_RECORD_LOCKED' },
        })
      }
    )
  })

  describe('one attempt', () => {
    itWithAdaptiveEngine(
      'requires the current publication acknowledgment and Edu-ID, including resumed attempts',
      async () => {
        const { courseId, quizId } = await createAssessmentFixture()
        const participant = await createStudent(courseId, 'assessment-access')
        const ctx = student(participant)
        await expect(
          startRaw({ practiceQuizId: quizId }, ctx)
        ).rejects.toMatchObject({
          extensions: { code: 'ADAPTIVE_ASSESSMENT_ACK_REQUIRED' },
        })
        await expect(
          startRaw(
            {
              practiceQuizId: quizId,
              assessmentPublicationId: crypto.randomUUID(),
            },
            ctx
          )
        ).rejects.toMatchObject({
          extensions: { code: 'ADAPTIVE_ASSESSMENT_ACK_REQUIRED' },
        })
        const { attemptId } = await startAdaptivePracticeQuizAttempt(
          { practiceQuizId: quizId },
          ctx
        )
        const normal = contextFor(participant, DB.UserRole.PARTICIPANT)
        await expect(
          resumeAdaptivePracticeQuizAttempt({ attemptId }, normal)
        ).rejects.toMatchObject({
          extensions: { code: 'ADAPTIVE_ASSESSMENT_AUTH_REQUIRED' },
        })
        await prisma.participantInvitation.deleteMany({
          where: { courseId, participantId: participant },
        })
        await expect(
          resumeAdaptivePracticeQuizAttempt({ attemptId }, ctx)
        ).rejects.toMatchObject({
          extensions: { code: 'ADAPTIVE_ASSESSMENT_INVITATION_REQUIRED' },
        })
      }
    )

    itWithAdaptiveEngine(
      'allows resuming but no restart, abandon or second start',
      async () => {
        const { courseId, quizId } = await createAssessmentFixture()
        const participantId = await createStudent(courseId, 'single')
        const ctx = student(participantId)
        const { attemptId } = await startAdaptivePracticeQuizAttempt(
          { practiceQuizId: quizId },
          ctx
        )

        await expect(
          restartAdaptivePracticeQuizAttempt({ attemptId }, ctx)
        ).rejects.toMatchObject(SINGLE_ATTEMPT)
        await expect(
          abandonAdaptivePracticeQuizAttempt({ attemptId }, ctx)
        ).rejects.toMatchObject(SINGLE_ATTEMPT)
        await expect(
          resumeAdaptivePracticeQuizAttempt({ attemptId }, ctx)
        ).resolves.toMatchObject({ attemptId, status: 'IN_PROGRESS' })

        const finished = await finishAttempt(quizId, participantId)
        expect(finished).toMatchObject({
          attemptId,
          status: 'COMPLETED',
          canStartNewAttempt: false,
        })
        await expect(
          startAdaptivePracticeQuizAttempt({ practiceQuizId: quizId }, ctx)
        ).rejects.toMatchObject(SINGLE_ATTEMPT)
        await expect(prisma.adaptivePracticeQuizAttempt.count()).resolves.toBe(
          1
        )
      }
    )

    itWithAdaptiveEngine(
      'creates one attempt for simultaneous starts',
      async () => {
        const { courseId, quizId } = await createAssessmentFixture()
        const ctx = student(await createStudent(courseId, 'parallel'))
        const states = await Promise.all(
          Array.from({ length: 4 }, () =>
            startAdaptivePracticeQuizAttempt({ practiceQuizId: quizId }, ctx)
          )
        )
        expect(new Set(states.map(({ attemptId }) => attemptId)).size).toBe(1)
        await expect(prisma.adaptivePracticeQuizAttempt.count()).resolves.toBe(
          1
        )
      }
    )

    itWithAdaptiveEngine('requires an accepted invitation', async () => {
      const { courseId, quizId } = await createAssessmentFixture()
      const participantId = await createStudent(courseId, 'uninvited', {
        invited: false,
      })
      await expect(
        startAdaptivePracticeQuizAttempt(
          { practiceQuizId: quizId },
          student(participantId)
        )
      ).rejects.toMatchObject({
        extensions: { code: 'ADAPTIVE_ASSESSMENT_INVITATION_REQUIRED' },
      })
    })

    itWithAdaptiveEngine('leaves normal quizzes restartable', async () => {
      const fixture = await createRuntimeFixture()
      const ctx = student(fixture.participantId)
      const first = await startAdaptivePracticeQuizAttempt(
        { practiceQuizId: fixture.quizId },
        ctx
      )
      const second = await restartAdaptivePracticeQuizAttempt(
        { attemptId: first.attemptId },
        ctx
      )
      expect(second.attemptId).not.toBe(first.attemptId)
      await expect(
        abandonAdaptivePracticeQuizAttempt({ attemptId: second.attemptId }, ctx)
      ).resolves.toMatchObject({ status: 'ABANDONED' })
    })
  })

  describe('results by name', () => {
    itWithAdaptiveEngine(
      'lists every participant with the level the student sees',
      async () => {
        const { ownerCtx, courseId, quizId } = await createAssessmentFixture()
        const finishedId = await createStudent(courseId, 'finished')
        const runningId = await createStudent(courseId, 'running')
        await createStudent(courseId, 'absent')
        await prisma.participantAccount.create({
          data: {
            participantId: finishedId,
            ssoId: 'sso-finished',
            ssoType: 'uzh',
            ssoEmail: 'finished@affiliation.example.com',
          },
        })
        const { attemptId } = await finishAttempt(quizId, finishedId)
        await startAdaptivePracticeQuizAttempt(
          { practiceQuizId: quizId },
          student(runningId)
        )

        const seen = await getAdaptivePracticeQuizResult(
          { attemptId },
          student(finishedId)
        )
        await expect(
          getAdaptivePracticeQuizAttemptDiagnostics(
            { practiceQuizId: quizId },
            ownerCtx,
            'true'
          )
        ).rejects.toMatchObject({
          extensions: { code: 'ADAPTIVE_DIAGNOSTICS_DISABLED' },
        })
        const results = await getAdaptivePracticeQuizAssessmentResults(
          { practiceQuizId: quizId },
          ownerCtx
        )
        expect(results!.competences.map(({ name }) => name)).toEqual([
          'Reading',
          'Writing',
        ])
        expect(results!.students).toMatchObject([
          {
            email: 'finished@affiliation.example.com',
            givenName: 'Given',
            surname: 'finished',
            matriculationNumber: '00-finished',
            status: 'COMPLETED',
            levelLabel: seen.levelLabel,
            confidence: seen.confidence,
            answeredQuestions: seen.answeredQuestions,
            completedAt: seen.completedAt,
            competenceLevels: seen.competenceProfile.map((node) => ({
              competenceId: node.id,
              levelLabel: node.levelLabel,
              roughLevelLabel: node.roughLevelLabel,
            })),
          },
          { surname: 'running', status: 'IN_PROGRESS', levelLabel: null },
          {
            surname: 'absent',
            email: 'absent@example.com',
            status: 'NOT_STARTED',
            answeredQuestions: null,
          },
        ])
      }
    )

    itWithAdaptiveEngine(
      'refuses users who do not administer the course',
      async () => {
        const { courseId, quizId } = await createAssessmentFixture()
        const query = (userId: string) =>
          getAdaptivePracticeQuizAssessmentResults(
            { practiceQuizId: quizId },
            lecturer(userId)
          )

        const quizAdmin = await createOwner()
        await prisma.derivedPermission.create({
          data: {
            practiceQuizId: quizId,
            userId: quizAdmin.id,
            permissionLevel: DB.PermissionLevel.ADMIN,
          },
        })
        await expect(query(quizAdmin.id)).resolves.toBeNull()
        await expect(
          finalizeExpiredAdaptivePracticeQuizAttempts(
            { practiceQuizId: quizId },
            lecturer(quizAdmin.id)
          )
        ).resolves.toBeNull()

        const courseEditor = await createOwner()
        await grantCourse(courseId, courseEditor.id, DB.PermissionLevel.WRITE)
        await expect(query(courseEditor.id)).resolves.toBeNull()

        const courseAdmin = await createOwner()
        await grantCourse(courseId, courseAdmin.id, DB.PermissionLevel.ADMIN)
        await expect(query(courseAdmin.id)).resolves.toMatchObject({
          students: [],
        })
      }
    )

    itWithAdaptiveEngine('returns nothing for a normal quiz', async () => {
      const fixture = await createRuntimeFixture()
      await grantCourse(
        fixture.courseId,
        fixture.ownerId,
        DB.PermissionLevel.OWNER
      )
      await setAssessmentCourse(fixture.courseId, true)
      await expect(
        getAdaptivePracticeQuizAssessmentResults(
          { practiceQuizId: fixture.quizId },
          lecturer(fixture.ownerId)
        )
      ).resolves.toBeNull()
    })

    itWithAdaptiveEngine('closes attempts whose time is up', async () => {
      const { ownerCtx, courseId, fixture } = await createAssessmentFixture()
      await prisma.competenceTree.update({
        where: { id: fixture.treeId },
        data: { defaultTimeLimitSeconds: 600 },
      })
      const timed = await createAdaptiveQuiz({
        courseId,
        fixture,
        ctx: ownerCtx,
        name: 'timed',
        totalQuestionCap: 6,
      })
      await publishPracticeQuiz({ id: timed.id }, ownerCtx)
      const expiredId = await createStudent(courseId, 'expired')
      const runningId = await createStudent(courseId, 'running')
      const args = { practiceQuizId: timed.id }
      const { attemptId } = await startAdaptivePracticeQuizAttempt(
        args,
        student(expiredId)
      )
      await startAdaptivePracticeQuizAttempt(args, student(runningId))
      await prisma.adaptivePracticeQuizAttempt.update({
        where: { id: attemptId },
        data: { startedAt: new Date(Date.now() - 3_600_000) },
      })

      const statuses = async () =>
        (await getAdaptivePracticeQuizAssessmentResults(
          args,
          ownerCtx
        ))!.students.map(({ status }) => status)
      await expect(statuses()).resolves.toEqual(['EXPIRED', 'IN_PROGRESS'])
      const counts = async () =>
        (await getAdaptivePracticeQuizCourseAssessment(
          { courseId },
          ownerCtx
        ))!.find(({ practiceQuizId }) => practiceQuizId === timed.id)
      await expect(counts()).resolves.toMatchObject({
        completedCount: 0,
        openCount: 2,
      })
      await expect(
        sweepExpiredAdaptiveAssessmentAttempts(prisma)
      ).resolves.toEqual({ finalized: 1, failed: 0 })
      await expect(statuses()).resolves.toEqual(['COMPLETED', 'IN_PROGRESS'])
      await expect(counts()).resolves.toMatchObject({
        completedCount: 1,
        openCount: 1,
      })
      await expect(
        finalizeExpiredAdaptivePracticeQuizAttempts(args, ownerCtx)
      ).resolves.toBe(0)
      const results = await getAdaptivePracticeQuizAssessmentResults(
        args,
        ownerCtx
      )
      expect(results!.students[0]).toMatchObject({
        durationSeconds: 600,
        timeRanOut: true,
      })
    })
  })

  describe('course assessment results', () => {
    itWithAdaptiveEngine(
      'lists the quizzes and the levels of one student',
      async () => {
        const { ownerCtx, courseId, quizId, fixture, quiz } =
          await createAssessmentFixture()
        // Never published and without attempts, so not listed.
        await createAdaptiveQuiz({
          courseId,
          fixture,
          ctx: ownerCtx,
          name: 'draft',
        })
        const finishedId = await createStudent(courseId, 'finished')
        const absentId = await createStudent(courseId, 'absent')
        const { attemptId } = await finishAttempt(quizId, finishedId)
        const listed = {
          practiceQuizId: quizId,
          displayName: quiz.displayName,
        }

        const list = () =>
          getAdaptivePracticeQuizCourseAssessment({ courseId }, ownerCtx)
        const counts = {
          ...listed,
          completedCount: 1,
          openCount: 0,
          participantCount: 2,
        }
        await expect(list()).resolves.toEqual([counts])

        const seen = await getAdaptivePracticeQuizResult(
          { attemptId },
          student(finishedId)
        )
        const studentQuizzes = (participantId: string) =>
          getAdaptivePracticeQuizCourseAssessmentStudent(
            { courseId, participantId },
            ownerCtx
          )
        await expect(studentQuizzes(finishedId)).resolves.toEqual([
          {
            ...listed,
            status: 'COMPLETED',
            timeRanOut: false,
            levelLabel: seen.levelLabel,
            confidence: seen.confidence,
            completedAt: seen.completedAt,
          },
        ])
        await expect(studentQuizzes(absentId)).resolves.toMatchObject([
          { ...listed, status: 'NOT_STARTED', levelLabel: null },
        ])

        // Course admins can hide a completed quiz from new starts, but may not erase results.
        await expect(
          unpublishPracticeQuiz({ id: quizId }, ownerCtx)
        ).resolves.toMatchObject({ status: DB.PublicationStatus.DRAFT })
        await expect(
          getAdaptivePracticeQuizState(
            { practiceQuizId: quizId },
            student(finishedId)
          )
        ).resolves.toMatchObject({ status: 'COMPLETED' })
        await expect(
          deletePracticeQuiz({ id: quizId }, ownerCtx)
        ).rejects.toMatchObject({
          extensions: { code: 'ADAPTIVE_ASSESSMENT_RECORD_LOCKED' },
        })
        await expect(list()).resolves.toEqual([counts])
        await expect(
          getStudentAdaptiveAssessmentQuizzes({ courseId }, student(finishedId))
        ).resolves.toMatchObject([
          { practiceQuizId: quizId, status: 'COMPLETED' },
        ])
      }
    )

    itWithAdaptiveEngine(
      'refuses non-admins and students of other courses',
      async () => {
        const { ownerCtx, courseId } = await createAssessmentFixture()
        const participantId = await createStudent(courseId, 'student')
        const editor = await createOwner()
        await grantCourse(courseId, editor.id, DB.PermissionLevel.WRITE)
        const editorCtx = lecturer(editor.id)
        await expect(
          getAdaptivePracticeQuizCourseAssessment({ courseId }, editorCtx)
        ).resolves.toBeNull()
        await expect(
          getAdaptivePracticeQuizCourseAssessmentStudent(
            { courseId, participantId },
            editorCtx
          )
        ).resolves.toBeNull()

        const outsider = await prisma.participant.create({
          data: { username: 'outsider', password: 'test' },
        })
        await expect(
          getAdaptivePracticeQuizCourseAssessmentStudent(
            { courseId, participantId: outsider.id },
            ownerCtx
          )
        ).resolves.toBeNull()
      }
    )

    itWithAdaptiveEngine(
      'leaves out quizzes whose results are anonymous',
      async () => {
        const fixture = await createRuntimeFixture()
        await grantCourse(
          fixture.courseId,
          fixture.ownerId,
          DB.PermissionLevel.OWNER
        )
        await setAssessmentCourse(fixture.courseId, true)
        await expect(
          getAdaptivePracticeQuizCourseAssessment(
            { courseId: fixture.courseId },
            lecturer(fixture.ownerId)
          )
        ).resolves.toEqual([])
      }
    )
  })

  itWithAdaptiveEngine(
    'leaves assessment attempts out of the calibration export',
    async () => {
      const fixture = await createRuntimeFixture({
        measurementVersion: DB.AdaptiveMeasurementVersion.IRT_V2_EAP_GRID_1,
      })
      const ctx = student(fixture.participantId)
      const state = await startAdaptivePracticeQuizAttempt(
        { practiceQuizId: fixture.quizId },
        ctx
      )
      await submitAdaptivePracticeQuizResponse(
        {
          attemptId: state.attemptId,
          servedItemId: state.servedItem!.poolItemId,
          response: { choiceIndices: [0] },
          elapsedSeconds: 1,
        },
        ctx
      )
      const exported = async () => {
        let rows = 0
        for await (const _row of selectFirstExposureRows(
          {
            treeId: fixture.treeId,
            scaleVersionId: fixture.publicationIdentity.scaleVersionId,
            datasetVersion: 'assessment-test',
          } as DB.AdaptiveCalibrationExportRequest,
          prisma
        )) {
          rows++
        }
        return rows
      }
      await expect(exported()).resolves.toBe(1)
      await prisma.practiceQuiz.update({
        where: { id: fixture.quizId },
        data: { isAssessmentEnabled: true },
      })
      await expect(exported()).resolves.toBe(0)
    }
  )
})
