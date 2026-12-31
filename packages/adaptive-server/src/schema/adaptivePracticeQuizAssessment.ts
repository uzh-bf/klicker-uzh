import type {
  AdaptivePermissionWrapper,
  AdaptiveSchemaBuilder,
} from '@klicker-uzh/graphql/adaptive-schema-host-types'
import * as DB from '@klicker-uzh/prisma/client'
import type {
  AdaptivePracticeQuizAssessmentCompetenceLevel,
  AdaptivePracticeQuizAssessmentResultStatus,
  AdaptivePracticeQuizAssessmentResults,
  AdaptivePracticeQuizAssessmentStudentResult,
  AdaptivePracticeQuizCourseAssessmentQuiz,
  AdaptivePracticeQuizCourseAssessmentStudentQuiz,
} from '../services/adaptivePracticeQuizzes.js'
import * as AdaptivePracticeQuizRuntimeService from '../services/adaptivePracticeQuizzes.js'

type QueryFieldBuilder = Parameters<
  Parameters<AdaptiveSchemaBuilder['queryFields']>[0]
>[0]
type MutationFieldBuilder = Parameters<
  Parameters<AdaptiveSchemaBuilder['mutationFields']>[0]
>[0]

const asUser = { authenticated: true, role: DB.UserRole.USER }

const RESULT_STATUSES = [
  'NOT_STARTED',
  'IN_PROGRESS',
  'EXPIRED',
  'COMPLETED',
] as const satisfies readonly AdaptivePracticeQuizAssessmentResultStatus[]

export function createAdaptivePracticeQuizAssessmentSchema(
  builder: AdaptiveSchemaBuilder
) {
  const ResultStatus = builder.enumType(
    'AdaptivePracticeQuizAssessmentResultStatus',
    { values: RESULT_STATUSES }
  )

  const CompetenceType = builder
    .objectRef<AdaptivePracticeQuizAssessmentResults['competences'][number]>(
      'AdaptivePracticeQuizAssessmentCompetence'
    )
    .implement({
      fields: (t) => ({
        id: t.exposeInt('id'),
        name: t.exposeString('name'),
      }),
    })

  const CompetenceLevelType = builder
    .objectRef<AdaptivePracticeQuizAssessmentCompetenceLevel>(
      'AdaptivePracticeQuizAssessmentCompetenceLevel'
    )
    .implement({
      fields: (t) => ({
        competenceId: t.exposeInt('competenceId'),
        levelLabel: t.exposeString('levelLabel', { nullable: true }),
        abstractLevelLabel: t.exposeString('abstractLevelLabel', {
          nullable: true,
        }),
        abstractMastered: t.exposeBoolean('abstractMastered', {
          nullable: true,
        }),
        roughLevelLabel: t.exposeString('roughLevelLabel', { nullable: true }),
      }),
    })

  const StudentResultType = builder
    .objectRef<AdaptivePracticeQuizAssessmentStudentResult>(
      'AdaptivePracticeQuizAssessmentStudentResult'
    )
    .implement({
      fields: (t) => ({
        participantId: t.exposeString('participantId'),
        email: t.exposeString('email', { nullable: true }),
        givenName: t.exposeString('givenName', { nullable: true }),
        surname: t.exposeString('surname', { nullable: true }),
        matriculationNumber: t.exposeString('matriculationNumber', {
          nullable: true,
        }),
        status: t.expose('status', { type: ResultStatus }),
        timeRanOut: t.exposeBoolean('timeRanOut'),
        levelLabel: t.exposeString('levelLabel', { nullable: true }),
        abstractLevelLabel: t.exposeString('abstractLevelLabel', {
          nullable: true,
        }),
        abstractMastered: t.exposeBoolean('abstractMastered', {
          nullable: true,
        }),
        confidence: t.exposeString('confidence', { nullable: true }),
        competenceLevels: t.expose('competenceLevels', {
          type: [CompetenceLevelType],
        }),
        answeredQuestions: t.exposeInt('answeredQuestions', {
          nullable: true,
        }),
        durationSeconds: t.exposeInt('durationSeconds', { nullable: true }),
        completedAt: t.expose('completedAt', { type: 'Date', nullable: true }),
      }),
    })

  const AdaptivePracticeQuizAssessmentResultsRef = builder
    .objectRef<AdaptivePracticeQuizAssessmentResults>(
      'AdaptivePracticeQuizAssessmentResults'
    )
    .implement({
      fields: (t) => ({
        practiceQuizId: t.exposeString('practiceQuizId'),
        name: t.exposeString('name'),
        competences: t.expose('competences', { type: [CompetenceType] }),
        students: t.expose('students', { type: [StudentResultType] }),
      }),
    })

  const AdaptivePracticeQuizCourseAssessmentQuizRef = builder
    .objectRef<AdaptivePracticeQuizCourseAssessmentQuiz>(
      'AdaptivePracticeQuizCourseAssessmentQuiz'
    )
    .implement({
      fields: (t) => ({
        practiceQuizId: t.exposeString('practiceQuizId'),
        displayName: t.exposeString('displayName'),
        completedCount: t.exposeInt('completedCount'),
        openCount: t.exposeInt('openCount'),
        participantCount: t.exposeInt('participantCount'),
      }),
    })

  const AdaptivePracticeQuizCourseAssessmentStudentQuizRef = builder
    .objectRef<AdaptivePracticeQuizCourseAssessmentStudentQuiz>(
      'AdaptivePracticeQuizCourseAssessmentStudentQuiz'
    )
    .implement({
      fields: (t) => ({
        practiceQuizId: t.exposeString('practiceQuizId'),
        displayName: t.exposeString('displayName'),
        status: t.expose('status', { type: ResultStatus }),
        timeRanOut: t.exposeBoolean('timeRanOut'),
        levelLabel: t.exposeString('levelLabel', { nullable: true }),
        abstractLevelLabel: t.exposeString('abstractLevelLabel', {
          nullable: true,
        }),
        abstractMastered: t.exposeBoolean('abstractMastered', {
          nullable: true,
        }),
        confidence: t.exposeString('confidence', { nullable: true }),
        completedAt: t.expose('completedAt', { type: 'Date', nullable: true }),
      }),
    })

  return {
    AdaptivePracticeQuizAssessmentResultsRef,
    AdaptivePracticeQuizCourseAssessmentQuizRef,
    AdaptivePracticeQuizCourseAssessmentStudentQuizRef,
  }
}

// Named results. The wrapper checks access to the quiz; the service also
// requires administering the assessment course and returns null otherwise.
export function adaptivePracticeQuizAssessmentQueryFields(
  t: QueryFieldBuilder,
  {
    withPermission,
    AdaptivePracticeQuizAssessmentResultsRef,
    AdaptivePracticeQuizCourseAssessmentQuizRef,
    AdaptivePracticeQuizCourseAssessmentStudentQuizRef,
  }: { withPermission: AdaptivePermissionWrapper } & ReturnType<
    typeof createAdaptivePracticeQuizAssessmentSchema
  >
) {
  return {
    adaptivePracticeQuizAssessmentResults: t.withAuth(asUser).field({
      nullable: true,
      type: AdaptivePracticeQuizAssessmentResultsRef,
      args: { practiceQuizId: t.arg.string({ required: true }) },
      resolve: withPermission(
        (args) => ({ practiceQuizId: args.practiceQuizId }),
        DB.PermissionLevel.READ,
        async (_, args, ctx) =>
          await AdaptivePracticeQuizRuntimeService.getAdaptivePracticeQuizAssessmentResults(
            args,
            ctx
          )
      ),
    }),
    adaptivePracticeQuizCourseAssessment: t.withAuth(asUser).field({
      nullable: true,
      type: [AdaptivePracticeQuizCourseAssessmentQuizRef],
      args: { courseId: t.arg.string({ required: true }) },
      resolve: withPermission(
        (args) => ({ courseId: args.courseId }),
        DB.PermissionLevel.ADMIN,
        async (_, args, ctx) =>
          await AdaptivePracticeQuizRuntimeService.getAdaptivePracticeQuizCourseAssessment(
            args,
            ctx
          )
      ),
    }),
    adaptivePracticeQuizCourseAssessmentStudent: t.withAuth(asUser).field({
      nullable: true,
      type: [AdaptivePracticeQuizCourseAssessmentStudentQuizRef],
      args: {
        courseId: t.arg.string({ required: true }),
        participantId: t.arg.string({ required: true }),
      },
      resolve: withPermission(
        (args) => ({ courseId: args.courseId }),
        DB.PermissionLevel.ADMIN,
        async (_, args, ctx) =>
          await AdaptivePracticeQuizRuntimeService.getAdaptivePracticeQuizCourseAssessmentStudent(
            args,
            ctx
          )
      ),
    }),
  }
}

export function adaptivePracticeQuizAssessmentMutationFields(
  t: MutationFieldBuilder,
  { withPermission }: { withPermission: AdaptivePermissionWrapper }
) {
  return {
    finalizeExpiredAdaptivePracticeQuizAttempts: t.withAuth(asUser).field({
      nullable: true,
      type: 'Int',
      args: { practiceQuizId: t.arg.string({ required: true }) },
      resolve: withPermission(
        (args) => ({ practiceQuizId: args.practiceQuizId }),
        DB.PermissionLevel.READ,
        async (_, args, ctx) =>
          await AdaptivePracticeQuizRuntimeService.finalizeExpiredAdaptivePracticeQuizAttempts(
            args,
            ctx
          )
      ),
    }),
  }
}
