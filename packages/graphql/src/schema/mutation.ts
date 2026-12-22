import * as DB from '@klicker-uzh/prisma/client'
import { ActivityType as ActivityTypeEnum } from '@klicker-uzh/types'
import { MISSING_CATALOG_COLLECTION_ID } from '@klicker-uzh/util'
import { z } from 'zod'
import builder from '../builder.js'
import { requireBetaPreference } from '../lib/featureFlags.js'
import * as AccountService from '../services/accounts.js'
import * as ActivitiesService from '../services/activities.js'
import * as ActivityTeamService from '../services/activityTeams.js'
import * as BetaEnrollmentService from '../services/betaEnrollment.js'
import * as ChatAccountUsageService from '../services/chatAccountUsage.js'
import * as ChatbotsService from '../services/chatbots.js'
import * as CourseDeletionService from '../services/courseDeletion.js'
import * as CourseDuplicationService from '../services/courseDuplication.js'
import * as CourseService from '../services/courses.js'
import * as ElementGenerationService from '../services/elementGeneration.js'
import * as ElementService from '../services/elements.js'
import * as EscapeRoomService from '../services/escapeRooms.js'
import * as FeedbackService from '../services/feedbacks.js'
import * as GroupService from '../services/groups.js'
import * as KnowledgeService from '../services/knowledge.js'
import * as LiveQuizService from '../services/liveQuizzes.js'
import * as MicroLearningService from '../services/microLearning.js'
import * as NotificationService from '../services/notifications.js'
import {
  completeParticipantDataUse,
  updateParticipantDataUseChoice,
} from '../services/participantAccountDataUse.js'
import * as ParticipantInvitationService from '../services/participantInvitations.js'
import * as ParticipantService from '../services/participants.js'
import * as PracticeQuizService from '../services/practiceQuizzes.js'
import { elementGenerationGraphQLResult } from '../services/questionGenerationErrors.js'
import * as ResourcesService from '../services/resources.js'
import * as ResponseExamplesService from '../services/responseExamples.js'
import * as SharingService from '../services/sharing.js'
import * as StacksService from '../services/stacks.js'
import * as SupportService from '../services/support.js'
import * as TemplateService from '../services/templates.js'
import { ActivityInfo } from './activities.js'
import { ActivityType, ElementFeedback } from './analytics.js'
import { PointCorrection, PointCorrectionType } from './assessment.js'
import { asChatbotAuthor } from './authScopes.js'
import {
  Course,
  CourseDeletionRequestPayload,
  CourseDuplicationStatus,
} from './course.js'
import {
  Element,
  ElementInstance,
  OptionsCaseStudyInput,
  OptionsChoicesInput,
  OptionsFreeTextInput,
  OptionsNumericalInput,
  OptionsSelectionInput,
  Tag,
  TemplateBlockInput,
} from './element.js'
import { ElementStatus, ElementType } from './elementData.js'
import {
  EscapeRoomConfigRef,
  EscapeRoomRulesInputRef,
  EscapeRoomSessionPhase,
  EscapeTeamSource,
} from './escapeRoomConfig.js'
import {
  ElementGenerationBuildInputRef,
  ElementGenerationBuildRef,
  ElementGenerationSaveResultRef,
  GeneratableElementType,
  GeneratedElementDraftInputRef,
  GeneratedElementDraftRef,
  GeneratedElementTagSelectionInputRef,
  PublishIncompleteElementGenerationInputRef,
  ReviewElementGenerationInputRef,
  SetGeneratedElementDecisionInputRef,
  StartElementGenerationInputRef,
  UpdateGeneratedElementDraftInputRef,
} from './elementGeneration.js'
import {
  GroupActivity,
  GroupActivityClueInput,
  GroupActivityDetails,
  GroupActivityGradingInput,
  GroupActivityInstance,
} from './groupActivity.js'
import {
  KBGraphQualityTier,
  KBKnowledgeGraphConfigType,
} from './kbKnowledgeGraph.js'
import {
  KB,
  KBChatbotBinding,
  KBFileUpload,
  KBIngestAllResult,
  KBResource,
  KBResourceMaterialType,
} from './knowledge.js'
import {
  ConfusionTimestep,
  EvaluationDisplaySetting,
  Feedback,
  FeedbackResponse,
  LiveQuiz,
  LiveQuizMeta,
} from './liveQuiz.js'
import { MicroLearning } from './microLearning.js'
import {
  AvatarSettingsInput,
  GroupMessage,
  LeaveCourseParticipation,
  LtiChatbotLogin,
  Participant,
  ParticipantAccountDataUse,
  ParticipantDataUse,
  ParticipantGroup,
  ParticipantInitialDataUseInput,
  ParticipantLearningData,
  ParticipantTokenData,
  Participation,
  SubscriptionObjectInput,
} from './participant.js'
import {
  AssessmentParticipantInvitation,
  AssessmentParticipantInvitationInput,
  CreateAssessmentParticipantInvitationsPayload,
} from './participantInvitation.js'
import {
  ElementBlockInput,
  ElementOrderType,
  ElementStackInput,
  EscapeRoomAttempt,
  EscapeRoomHintResult,
  PracticeQuiz,
  ReviewStatus,
  StackFeedback,
  StackResponseInput,
} from './practiceQuiz.js'
import {
  AnswerCollection,
  AnswerCollectionEntry,
  ChatAccountUsageOverviewRef,
  Chatbot,
  ChatbotExamSchedule,
  ChatbotExamScheduleAction,
  ChatbotRevisionSaveInputRef,
} from './resource.js'
import {
  CaptureResponseExampleResult,
  ResponseExampleSet,
  ResponseExampleStyle,
} from './responseExample.js'
import {
  ActivityLogEntry,
  CatalogCollection,
  CatalogObject,
  ElementBatchSharingResult,
  ObjectAccess,
  ObjectType,
  PermissionInfo,
  PermissionLevel,
  UserGroup,
  UserGroupMembersInput,
} from './sharing.js'
import {
  AiSubscriptionTier,
  BetaEnrollmentCapability,
  FileUploadSAS,
  LocaleType,
  User,
  UserInfo,
  UserLogin,
  UserLoginScope,
} from './user.js'

// shorthand for frequently accessed functions
const checkAccess = SharingService.checkAccess
const withPermission = SharingService.withPermission

export const Mutation = builder.mutationType({
  fields(t) {
    const asParticipant = { authenticated: true, role: DB.UserRole.PARTICIPANT }
    const asActivityTeamMember = (
      _parent: unknown,
      args: Record<string, unknown>
      // an empty id must fail the scope instead of leaving it out
    ) => ({ activityTeamMember: (args.groupActivityId as string) || 'none' })
    const asTemporaryParticipant = {
      authenticated: true,
      role: DB.UserRole.TEMPORARY_PARTICIPANT,
    }
    const asUser = { authenticated: true, role: DB.UserRole.USER }
    const asAdmin = { authenticated: true, role: DB.UserRole.ADMIN }
    const asUserSessionExec = {
      ...asUser,
      scope: DB.UserLoginScope.SESSION_EXEC,
    }
    const asUserFullAccess = { ...asUser, scope: DB.UserLoginScope.FULL_ACCESS }
    const asUserFullAccessForStandardActivities = asUserFullAccess
    const asUserOwner = { ...asUser, scope: DB.UserLoginScope.ACCOUNT_OWNER }
    const courseCreationArgs = {
      name: t.arg.string({ required: true }),
      displayName: t.arg.string({ required: true }),
      description: t.arg.string({ required: false }),
      color: t.arg.string({ required: false }),
      startDate: t.arg({ type: 'Date', required: true }),
      endDate: t.arg({ type: 'Date', required: true }),
      isGroupCreationEnabled: t.arg.boolean({ required: true }),
      groupDeadlineDate: t.arg({ type: 'Date', required: true }),
      maxGroupSize: t.arg.int({ required: true }),
      preferredGroupSize: t.arg.int({ required: true }),
      language: t.arg({ type: LocaleType, required: true }),
      notificationEmail: t.arg.string({
        required: false,
        validate: { email: true },
      }),
    }

    return {
      // ----- ANONYMOUS OPERATIONS -----
      // #region
      addConfusionTimestep: t.field({
        nullable: true,
        type: ConfusionTimestep,
        args: {
          quizId: t.arg.string({ required: true }),
          difficulty: t.arg.int({ required: true }),
          speed: t.arg.int({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await FeedbackService.addConfusionTimestep(args, ctx)
        },
      }),

      changeParticipantLocale: t.field({
        nullable: true,
        type: Participant,
        args: { locale: t.arg({ type: LocaleType, required: true }) },
        resolve: async (_, args, ctx) => {
          return await AccountService.changeParticipantLocale(args, ctx)
        },
      }),

      createFeedback: t.field({
        nullable: true,
        type: Feedback,
        args: {
          quizId: t.arg.string({ required: true }),
          content: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await FeedbackService.createFeedback(args, ctx)
        },
      }),

      voteFeedbackResponse: t.field({
        nullable: true,
        type: FeedbackResponse,
        args: {
          id: t.arg.int({ required: true }),
          incrementUpvote: t.arg.int({ required: true }),
          incrementDownvote: t.arg.int({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await FeedbackService.voteFeedbackResponse(args, ctx)
        },
      }),

      upvoteFeedback: t.field({
        nullable: true,
        type: Feedback,
        args: {
          feedbackId: t.arg.int({ required: true }),
          increment: t.arg.int({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await FeedbackService.upvoteFeedback(args, ctx)
        },
      }),

      loginParticipant: t.id({
        nullable: true,
        args: {
          usernameOrEmail: t.arg.string({ required: true }),
          password: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await AccountService.loginParticipant(args, ctx)
        },
      }),

      loginTemporaryParticipant: t.id({
        nullable: true,
        args: {
          liveQuizId: t.arg.string({ required: true }),
          pseudonym: t.arg.string({ required: true }),
          avatar: t.arg.string({ required: false }),
        },
        resolve: async (_, args, ctx) => {
          return await AccountService.loginTemporaryParticipant(args, ctx)
        },
      }),

      loginParticipantMagicLink: t.id({
        nullable: true,
        args: { token: t.arg.string({ required: true }) },
        resolve: async (_, args, ctx) => {
          return await AccountService.loginParticipantMagicLink(args, ctx)
        },
      }),

      activateParticipantAccount: t.id({
        nullable: true,
        args: { token: t.arg.string({ required: true }) },
        resolve: async (_, args, ctx) => {
          return await AccountService.activateParticipantAccount(args, ctx)
        },
      }),

      sendMagicLink: t.boolean({
        nullable: true,
        args: { usernameOrEmail: t.arg.string({ required: true }) },
        resolve: async (_, args, ctx) => {
          // TODO: at some point we should do rate limiting or similar things here (to prevent spamming)
          return AccountService.sendMagicLink(args, ctx)
        },
      }),

      // createParticipantAndJoinCourse: t.field({
      //   nullable: true,
      //   type: Participant,
      //   args: {
      //     username: t.arg.string({ required: true }),
      //     password: t.arg.string({ required: true }),
      //     courseId: t.arg.string({ required: true }),
      //     pin: t.arg.int({ required: true }),
      //   },
      //   resolve: async(_, args, ctx) => {
      //     return await  ParticipantService.createParticipantAndJoinCourse(args, ctx)
      //   },
      // }),

      // registerParticipantFromLTI: t.field({
      //   nullable: true,
      //   type: ParticipantLearningData,
      //   args: {
      //     courseId: t.arg.string({ required: true }),
      //     participantId: t.arg.string({ required: true }),
      //     email: t.arg.string({ required: true }),
      //   },
      //   resolve: async(_, args, ctx) => {
      //     return await  ParticipantService.registerParticipantFromLTI(args, ctx)
      //   },
      // }),

      setLiveQuizPin: t.field({
        nullable: false,
        type: 'Boolean',
        args: {
          liveQuizId: t.arg.string({ required: true }),
          pin: t.arg.string({
            required: true,
            validate: { minLength: 6, maxLength: 6, regex: /^[A-Z0-9]+$/ },
          }),
        },
        resolve: async (_, args, ctx) => {
          return await LiveQuizService.setLiveQuizPinCookie(args, ctx)
        },
      }),

      respondToElementStack: t.field({
        nullable: true,
        type: StackFeedback,
        args: {
          stackId: t.arg.int({ required: true }),
          courseId: t.arg.string({ required: true }),
          responses: t.arg({ type: [StackResponseInput], required: true }),
          stackAnswerTime: t.arg.int({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await StacksService.respondToElementStack(args, ctx)
        },
      }),

      createParticipantAccount: t.field({
        nullable: true,
        type: ParticipantTokenData,
        args: {
          username: t.arg.string({
            required: true,
            validate: { minLength: 5, maxLength: 15 },
          }),
          password: t.arg.string({ required: true }),
          email: t.arg.string({ required: true, validate: { email: true } }),
          isProfilePublic: t.arg.boolean({ required: true }),
          courseId: t.arg.string({ required: false }),
          signedLtiData: t.arg.string({ required: false }),
          dataUse: t.arg({
            type: ParticipantInitialDataUseInput,
            required: true,
          }),
        },
        resolve: async (_, args, ctx) => {
          return await AccountService.createParticipantAccount(args, ctx)
        },
      }),

      loginParticipantForLtiChatbot: t.field({
        type: LtiChatbotLogin,
        args: {
          signedLtiData: t.arg.string({ required: true }),
          courseId: t.arg.string({
            required: true,
            validate: { schema: z.string().guid() },
          }),
          chatbotId: t.arg.string({
            required: true,
            validate: { schema: z.string().guid() },
          }),
          participantToken: t.arg.string(),
        },
        resolve: (_, args, ctx) =>
          AccountService.loginParticipantForLtiChatbot(args, ctx),
      }),

      loginParticipantForElearningChatbot: t.field({
        type: LtiChatbotLogin,
        args: {
          grant: t.arg.string({ required: true }),
          courseId: t.arg.string({
            required: true,
            validate: { schema: z.string().guid() },
          }),
          chatbotId: t.arg.string({
            required: true,
            validate: { schema: z.string().guid() },
          }),
        },
        resolve: (_, args, ctx) =>
          AccountService.loginParticipantForElearningChatbot(args, ctx),
      }),
      loginParticipantWithLti: t.field({
        nullable: true,
        type: ParticipantTokenData,
        args: {
          signedLtiData: t.arg.string({ required: true }),
          courseId: t.arg.string({ required: false }),
        },
        resolve: async (_, args, ctx) => {
          return await AccountService.loginParticipantWithLti(args, ctx)
        },
      }),
      // #endregion

      // ----- PARTICIPANT OPERATIONS
      // #region
      addMessageToGroup: t.withAuth(asParticipant).field({
        nullable: true,
        type: GroupMessage,
        args: {
          groupId: t.arg.string({ required: true }),
          content: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await GroupService.addMessageToGroup(args, ctx)
        },
      }),

      ensureParticipation: t.withAuth(asParticipant).boolean({
        args: {
          courseId: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await CourseService.ensureParticipation(args, ctx)
        },
      }),

      joinCourseLeaderboard: t.withAuth(asParticipant).field({
        nullable: true,
        type: ParticipantLearningData,
        args: {
          courseId: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await CourseService.joinCourseLeaderboard(args, ctx)
        },
      }),

      startGroupActivity: t.withAuth(asParticipant).field({
        nullable: true,
        type: GroupActivityDetails,
        args: {
          activityId: t.arg.string({ required: true }),
          groupId: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await GroupService.startGroupActivity(args, ctx)
        },
      }),

      joinCourseWithPin: t.withAuth(asParticipant).field({
        nullable: true,
        type: Participant,
        args: {
          pin: t.arg.int({
            required: true,
            validate: { min: 0, max: 999999999 },
          }),
        },
        resolve: async (_, args, ctx) => {
          return await CourseService.joinCourseWithPin(args, ctx)
        },
      }),

      manualRandomGroupAssignments: t.withAuth(asUserFullAccess).field({
        type: [ParticipantGroup],
        nullable: true,
        args: { courseId: t.arg.string({ required: true }) },
        resolve: withPermission(
          (args) => ({ courseId: args.courseId }),
          DB.PermissionLevel.WRITE,
          async (_, args, ctx) => {
            return await GroupService.manualRandomGroupAssignments(args, ctx)
          }
        ),
      }),

      joinParticipantGroup: t.withAuth(asParticipant).string({
        nullable: true,
        args: {
          courseId: t.arg.string({ required: true }),
          code: t.arg.int({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await GroupService.joinParticipantGroup(args, ctx)
        },
      }),

      updateParticipantProfile: t.withAuth(asParticipant).field({
        nullable: true,
        type: Participant,
        args: {
          isProfilePublic: t.arg.boolean({ required: false }),
          email: t.arg.string({ required: true, validate: { email: true } }),
          username: t.arg.string({
            required: true,
            validate: { minLength: 5, maxLength: 15 },
          }),
          password: t.arg.string({ required: false }),
        },
        resolve: async (_, args, ctx) => {
          return await ParticipantService.updateParticipantProfile(args, ctx)
        },
      }),

      updateParticipantAvatar: t.withAuth(asParticipant).field({
        nullable: true,
        type: Participant,
        args: {
          avatar: t.arg.string({ required: true }),
          avatarSettings: t.arg({ type: AvatarSettingsInput, required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await ParticipantService.updateParticipantAvatar(args, ctx)
        },
      }),

      completeParticipantDataUse: t.withAuth(asParticipant).field({
        type: ParticipantAccountDataUse,
        args: {
          expectedRevision: t.arg.int({ required: true }),
          disclosureVersion: t.arg.string({ required: true }),
          researchConsent: t.arg.boolean({ required: true }),
          learningAnalyticsConsent: t.arg.boolean({ required: true }),
          acknowledged: t.arg.boolean({ required: true }),
        },
        resolve: (_, args, ctx) => completeParticipantDataUse(args, ctx),
      }),

      setResearchConsent: t.withAuth(asParticipant).field({
        nullable: true,
        type: ParticipantDataUse,
        args: {
          consent: t.arg.boolean({ required: true }),
          expectedRevision: t.arg.int({ required: true }),
          disclosureVersion: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await updateParticipantDataUseChoice('research', args, ctx)
        },
      }),

      setLearningAnalyticsConsent: t.withAuth(asParticipant).field({
        nullable: true,
        type: ParticipantDataUse,
        args: {
          consent: t.arg.boolean({ required: true }),
          expectedRevision: t.arg.int({ required: true }),
          disclosureVersion: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await updateParticipantDataUseChoice('analytics', args, ctx)
        },
      }),

      leaveParticipantGroup: t.withAuth(asParticipant).field({
        nullable: true,
        type: ParticipantGroup,
        args: {
          courseId: t.arg.string({ required: true }),
          groupId: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await GroupService.leaveParticipantGroup(args, ctx)
        },
      }),

      renameParticipantGroup: t.withAuth(asParticipant).field({
        nullable: true,
        type: ParticipantGroup,
        args: {
          groupId: t.arg.string({ required: true }),
          name: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await GroupService.renameParticipantGroup(args, ctx)
        },
      }),

      subscribeToPush: t.withAuth(asParticipant).field({
        nullable: true,
        type: Participation,
        args: {
          subscriptionObject: t.arg({
            type: SubscriptionObjectInput,
            required: true,
          }),
          courseId: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await NotificationService.subscribeToPush(args, ctx)
        },
      }),

      unsubscribeFromPush: t.withAuth(asParticipant).boolean({
        nullable: true,
        args: {
          courseId: t.arg.string({ required: true }),
          endpoint: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await NotificationService.unsubscribeFromPush(args, ctx)
        },
      }),

      submitGroupActivityDecisions: t.withAuth(asParticipant).field({
        nullable: true,
        type: 'Int',
        args: {
          activityId: t.arg.int({ required: true }),
          responses: t.arg({ type: [StackResponseInput], required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await GroupService.submitGroupActivityDecisions(args, ctx)
        },
      }),

      logoutParticipant: t.withAuth(asParticipant).id({
        nullable: true,
        resolve: async (_, __, ctx) => {
          return await AccountService.logoutParticipant(ctx)
        },
      }),

      logoutTemporaryParticipant: t.withAuth(asTemporaryParticipant).boolean({
        nullable: true,
        args: { liveQuizId: t.arg.string({ required: true }) },
        resolve: async (_, args, ctx) => {
          return await AccountService.logoutTemporaryParticipant(args, ctx)
        },
      }),

      leaveCourseLeaderboard: t.withAuth(asParticipant).field({
        nullable: true,
        type: LeaveCourseParticipation,
        args: { courseId: t.arg.string({ required: true }) },
        resolve: async (_, args, ctx) => {
          return await CourseService.leaveCourseLeaderboard(args, ctx)
        },
      }),

      markMicroLearningCompleted: t.withAuth(asParticipant).field({
        nullable: true,
        type: Participation,
        args: {
          id: t.arg.string({ required: true }),
          courseId: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await MicroLearningService.markMicroLearningCompleted(
            args,
            ctx
          )
        },
      }),

      createParticipantGroup: t.withAuth(asParticipant).field({
        nullable: true,
        type: ParticipantGroup,
        args: {
          courseId: t.arg.string({ required: true }),
          name: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await GroupService.createParticipantGroup(args, ctx)
        },
      }),

      joinRandomCourseGroupPool: t.withAuth(asParticipant).boolean({
        nullable: false,
        args: { courseId: t.arg.string({ required: true }) },
        resolve: async (_, args, ctx) => {
          return await GroupService.joinRandomCourseGroupPool(args, ctx)
        },
      }),

      leaveRandomCourseGroupPool: t.withAuth(asParticipant).boolean({
        nullable: false,
        args: { courseId: t.arg.string({ required: true }) },
        resolve: async (_, args, ctx) => {
          return await GroupService.leaveRandomCourseGroupPool(args, ctx)
        },
      }),

      bookmarkElementStack: t.withAuth(asParticipant).field({
        nullable: true,
        type: ['Int'],
        args: {
          courseId: t.arg.string({ required: true }),
          stackId: t.arg.int({ required: true }),
          bookmarked: t.arg.boolean({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await ParticipantService.bookmarkElementStack(args, ctx)
        },
      }),

      flagElement: t.withAuth(asParticipant).field({
        type: ElementFeedback,
        nullable: true,
        args: {
          elementInstanceId: t.arg.int({ required: true }),
          elementId: t.arg.int({ required: true }),
          content: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await ParticipantService.flagElement(args, ctx)
        },
      }),

      rateElement: t.withAuth(asParticipant).field({
        nullable: true,
        type: ElementFeedback,
        args: {
          elementInstanceId: t.arg.int({ required: true }),
          elementId: t.arg.int({ required: true }),
          rating: t.arg.int({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await ParticipantService.rateElement(args, ctx)
        },
      }),

      deleteParticipantAccount: t.withAuth(asParticipant).boolean({
        nullable: true,
        resolve: async (_, __, ctx) => {
          return await AccountService.deleteParticipantAccount(ctx)
        },
      }),
      // #endregion

      // ----- USER OPERATIONS -----
      // #region
      changeUserLocale: t.withAuth(asUser).field({
        nullable: true,
        type: User,
        args: { locale: t.arg({ type: LocaleType, required: true }) },
        resolve: async (_, args, ctx) => {
          return await AccountService.changeUserLocale(args, ctx)
        },
      }),

      cancelLiveQuiz: t.withAuth(asUserSessionExec).field({
        nullable: true,
        type: LiveQuiz,
        args: { id: t.arg.string({ required: true }) },
        resolve: withPermission(
          (args) => ({ liveQuizId: args.id }),
          DB.PermissionLevel.EXECUTE,
          async (_, args, ctx) => {
            return await LiveQuizService.cancelLiveQuiz(args, ctx)
          }
        ),
      }),

      enableCourseGamification: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: Course,
        args: { courseId: t.arg.string({ required: true }) },
        resolve: withPermission(
          (args) => ({ courseId: args.courseId }),
          DB.PermissionLevel.WRITE,
          async (_, args, ctx) => {
            return await CourseService.enableGamification(args, ctx)
          }
        ),
      }),

      requestCourseDeletion: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: CourseDeletionRequestPayload,
        args: {
          id: t.arg.string({ required: true }),
          deleteDraftActivities: t.arg.boolean(),
        },
        resolve: withPermission(
          (args) => ({ courseId: args.id }),
          DB.PermissionLevel.ADMIN,
          async (_, args, ctx) => {
            const request = await CourseDeletionService.requestCourseDeletion(
              args,
              ctx
            )
            return { courseId: request.courseId }
          }
        ),
      }),

      deleteTag: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: Tag,
        args: { id: t.arg.int({ required: true }) },
        resolve: async (_, args, ctx) => {
          return await ElementService.deleteTag(args, ctx)
        },
      }),

      deleteElement: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: Element,
        args: { id: t.arg.int({ required: true }) },
        resolve: withPermission(
          (args) => ({ elementId: args.id }),
          DB.PermissionLevel.ADMIN,
          async (_, args, ctx) => {
            return await ElementService.deleteElement(args, ctx)
          }
        ),
      }),

      editTag: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: Tag,
        args: {
          id: t.arg.int({ required: true }),
          name: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await ElementService.editTag(args, ctx)
        },
      }),

      endLiveQuiz: t.withAuth(asUserSessionExec).field({
        nullable: true,
        type: LiveQuiz,
        args: { id: t.arg.string({ required: true }) },
        resolve: withPermission(
          (args) => ({ liveQuizId: args.id }),
          DB.PermissionLevel.EXECUTE,
          async (_, args, ctx) => {
            return await LiveQuizService.endLiveQuiz(args, ctx)
          }
        ),
      }),

      startLiveQuiz: t.withAuth(asUserSessionExec).field({
        nullable: true,
        type: LiveQuizMeta,
        args: { id: t.arg.string({ required: true }) },
        resolve: withPermission(
          (args) => ({ liveQuizId: args.id }),
          DB.PermissionLevel.EXECUTE,
          async (_, args, ctx) => {
            return await LiveQuizService.startLiveQuiz(args, ctx)
          }
        ),
      }),

      scheduleLiveQuiz: t.withAuth(asUserSessionExec).field({
        nullable: true,
        type: LiveQuizMeta,
        args: {
          id: t.arg.string({ required: true }),
          availableFrom: t.arg({ type: 'Date', required: false }),
        },
        resolve: withPermission(
          (args) => ({ liveQuizId: args.id }),
          DB.PermissionLevel.EXECUTE,
          async (_, args, ctx) => {
            return await LiveQuizService.scheduleLiveQuiz(args, ctx)
          }
        ),
      }),

      unpublishLiveQuiz: t.withAuth(asUserSessionExec).field({
        nullable: true,
        type: LiveQuizMeta,
        args: { id: t.arg.string({ required: true }) },
        resolve: withPermission(
          (args) => ({ liveQuizId: args.id }),
          DB.PermissionLevel.EXECUTE,
          async (_, args, ctx) => {
            return await LiveQuizService.unpublishLiveQuiz(args, ctx)
          }
        ),
      }),

      deleteFeedback: t.withAuth(asUserSessionExec).field({
        nullable: true,
        type: Feedback,
        args: {
          id: t.arg.int({ required: true }),
          liveQuizId: t.arg.string({ required: true }),
        },
        resolve: withPermission(
          (args) => ({ liveQuizId: args.liveQuizId }),
          DB.PermissionLevel.EXECUTE,
          async (_, args, ctx) => {
            return await FeedbackService.deleteFeedback(args, ctx)
          }
        ),
      }),

      deleteFeedbackResponse: t.withAuth(asUserSessionExec).field({
        nullable: true,
        type: Feedback,
        args: {
          id: t.arg.int({ required: true }),
          liveQuizId: t.arg.string({ required: true }),
        },
        resolve: withPermission(
          (args) => ({ liveQuizId: args.liveQuizId }),
          DB.PermissionLevel.EXECUTE,
          async (_, args, ctx) => {
            return await FeedbackService.deleteFeedbackResponse(args, ctx)
          }
        ),
      }),

      pinFeedback: t.withAuth(asUserSessionExec).field({
        nullable: true,
        type: Feedback,
        args: {
          id: t.arg.int({ required: true }),
          isPinned: t.arg.boolean({ required: true }),
          liveQuizId: t.arg.string({ required: true }),
        },
        resolve: withPermission(
          (args) => ({ liveQuizId: args.liveQuizId }),
          DB.PermissionLevel.EXECUTE,
          async (_, args, ctx) => {
            return await FeedbackService.pinFeedback(args, ctx)
          }
        ),
      }),

      publishFeedback: t.withAuth(asUserSessionExec).field({
        nullable: true,
        type: Feedback,
        args: {
          id: t.arg.int({ required: true }),
          isPublished: t.arg.boolean({ required: true }),
          liveQuizId: t.arg.string({ required: true }),
        },
        resolve: withPermission(
          (args) => ({ liveQuizId: args.liveQuizId }),
          DB.PermissionLevel.EXECUTE,
          async (_, args, ctx) => {
            return await FeedbackService.publishFeedback(args, ctx)
          }
        ),
      }),

      resolveFeedback: t.withAuth(asUserSessionExec).field({
        nullable: true,
        type: Feedback,
        args: {
          id: t.arg.int({ required: true }),
          isResolved: t.arg.boolean({ required: true }),
          liveQuizId: t.arg.string({ required: true }),
        },
        resolve: withPermission(
          (args) => ({ liveQuizId: args.liveQuizId }),
          DB.PermissionLevel.EXECUTE,
          async (_, args, ctx) => {
            return await FeedbackService.resolveFeedback(args, ctx)
          }
        ),
      }),

      respondToFeedback: t.withAuth(asUserSessionExec).field({
        nullable: true,
        type: Feedback,
        args: {
          id: t.arg.int({ required: true }),
          responseContent: t.arg.string({ required: true }),
          liveQuizId: t.arg.string({ required: true }),
        },
        resolve: withPermission(
          (args) => ({ liveQuizId: args.liveQuizId }),
          DB.PermissionLevel.EXECUTE,
          async (_, args, ctx) => {
            return await FeedbackService.respondToFeedback(args, ctx)
          }
        ),
      }),

      logoutUser: t.withAuth(asUser).id({
        nullable: true,
        resolve: async (_, args, ctx) => {
          return await AccountService.logoutUser(args, ctx)
        },
      }),

      deactivateLiveQuizBlock: t.withAuth(asUserSessionExec).boolean({
        nullable: true,
        args: {
          quizId: t.arg.string({ required: true }),
          blockId: t.arg.int({ required: true }),
        },
        resolve: withPermission(
          (args) => ({ liveQuizId: args.quizId }),
          DB.PermissionLevel.EXECUTE,
          async (_, args, ctx) => {
            return await LiveQuizService.deactivateLiveQuizBlock(args, ctx)
          }
        ),
      }),

      updateEvaluationDisplay: t.withAuth(asUserSessionExec).field({
        nullable: true,
        type: EvaluationDisplaySetting,
        args: {
          quizId: t.arg.string({ required: true }),
          instanceId: t.arg.int({ required: true }),
          chartType: t.arg.string({ required: false }),
          showSolution: t.arg.boolean({ required: false }),
          showPercentages: t.arg.boolean({ required: false }),
        },
        resolve: withPermission(
          (args) => ({ liveQuizId: args.quizId }),
          DB.PermissionLevel.EXECUTE,
          async (_, args, ctx) => {
            return await LiveQuizService.updateEvaluationDisplay(args, ctx)
          }
        ),
      }),

      changeLiveQuizSettings: t.withAuth(asUserSessionExec).field({
        nullable: true,
        type: LiveQuiz,
        args: {
          id: t.arg.string({ required: true }),
          isLiveQAEnabled: t.arg.boolean({ required: false }),
          isConfusionFeedbackEnabled: t.arg.boolean({ required: false }),
          isModerationEnabled: t.arg.boolean({ required: false }),
        },
        resolve: withPermission(
          (args) => ({ liveQuizId: args.id }),
          DB.PermissionLevel.EXECUTE,
          async (_, args, ctx) => {
            return await LiveQuizService.changeLiveQuizSettings(args, ctx)
          }
        ),
      }),

      activateLiveQuizBlock: t.withAuth(asUserSessionExec).field({
        nullable: true,
        type: LiveQuiz,
        args: {
          quizId: t.arg.string({ required: true }),
          blockId: t.arg.int({ required: true }),
        },
        resolve: withPermission(
          (args) => ({ liveQuizId: args.quizId }),
          DB.PermissionLevel.EXECUTE,
          async (_, args, ctx) => {
            return await LiveQuizService.activateLiveQuizBlock(args, ctx)
          }
        ),
      }),

      createLiveQuiz: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: ActivityInfo,
        args: {
          name: t.arg.string({ required: true }),
          displayName: t.arg.string({ required: true }),
          description: t.arg.string({ required: false }),
          blocks: t.arg({ type: [ElementBlockInput], required: true }),
          courseId: t.arg.string({ required: false }),
          multiplier: t.arg.int({ required: true }),

          defaultPoints: t.arg.int({ required: false }),
          defaultCorrectPoints: t.arg.int({ required: false }),
          maxBonusPoints: t.arg.int({ required: false }),
          timeToZeroBonus: t.arg.int({ required: false }),
          isGamificationEnabled: t.arg.boolean({ required: true }),
          isPinProtected: t.arg.boolean({ required: true }),
          isConfusionFeedbackEnabled: t.arg.boolean({ required: true }),
          isLiveQAEnabled: t.arg.boolean({ required: true }),
          isModerationEnabled: t.arg.boolean({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await LiveQuizService.manipulateLiveQuiz(args, ctx)
        },
      }),

      editLiveQuiz: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: ActivityInfo,
        args: {
          id: t.arg.string({ required: true }),
          name: t.arg.string({ required: true }),
          displayName: t.arg.string({ required: true }),
          description: t.arg.string({ required: false }),
          blocks: t.arg({ type: [ElementBlockInput], required: true }),
          courseId: t.arg.string({ required: false }),
          multiplier: t.arg.int({ required: true }),

          defaultPoints: t.arg.int({ required: false }),
          defaultCorrectPoints: t.arg.int({ required: false }),
          maxBonusPoints: t.arg.int({ required: false }),
          timeToZeroBonus: t.arg.int({ required: false }),
          isGamificationEnabled: t.arg.boolean({ required: true }),
          isPinProtected: t.arg.boolean({ required: true }),
          isConfusionFeedbackEnabled: t.arg.boolean({ required: true }),
          isLiveQAEnabled: t.arg.boolean({ required: true }),
          isModerationEnabled: t.arg.boolean({ required: true }),
        },
        resolve: withPermission(
          (args) => ({ liveQuizId: args.id }),
          DB.PermissionLevel.WRITE,
          async (_, args, ctx) => {
            return await LiveQuizService.manipulateLiveQuiz(args, ctx)
          }
        ),
      }),

      changeElementStatus: t.withAuth(asUserFullAccess).boolean({
        nullable: true,
        args: {
          elementId: t.arg.int({ required: true }),
          status: t.arg({ type: ElementStatus, required: true }),
        },
        resolve: withPermission(
          (args) => ({ elementId: args.elementId }),
          DB.PermissionLevel.READ,
          async (_, args, ctx) => {
            return await ElementService.changeElementStatus(args, ctx)
          }
        ),
      }),

      manipulateContentElement: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: Element,
        args: {
          id: t.arg.int({ required: false }),
          status: t.arg({ type: ElementStatus, required: false }),
          name: t.arg.string({ required: false }),
          content: t.arg.string({ required: false }),
          basePoints: t.arg.boolean({ required: false }),
          pointsMultiplier: t.arg.int({ required: false }),
          tags: t.arg.stringList({ required: false }),
        },
        resolve: async (_, args, ctx) => {
          // if element is edited, >= WRITE permissions on element required
          if (typeof args.id !== 'undefined' && args.id !== null) {
            const validAccess = await checkAccess(
              [
                {
                  elementId: args.id,
                  minimumPermissionLevel: DB.PermissionLevel.WRITE,
                },
              ],
              ctx
            )
            if (!validAccess) {
              return null
            }
          }

          return await ElementService.manipulateElement(
            { ...args, type: DB.ElementType.CONTENT },
            ctx
          )
        },
      }),

      manipulateQrScanElement: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: Element,
        args: {
          id: t.arg.int({ required: false }),
          status: t.arg({ type: ElementStatus, required: false }),
          name: t.arg.string({ required: false }),
          content: t.arg.string({ required: false }),
          explanation: t.arg.string({ required: false }),
          basePoints: t.arg.boolean({ required: false }),
          pointsMultiplier: t.arg.int({ required: false }),
          tags: t.arg.stringList({ required: false }),
        },
        resolve: async (_, args, ctx) => {
          if (args.id != null) {
            const validAccess = await checkAccess(
              [
                {
                  elementId: args.id,
                  minimumPermissionLevel: DB.PermissionLevel.WRITE,
                },
              ],
              ctx
            )
            if (!validAccess) return null
          } else {
            await requireBetaPreference(ctx)
          }

          return await ElementService.manipulateElement(
            { ...args, type: DB.ElementType.QR_SCAN },
            ctx
          )
        },
      }),

      manipulateFlashcardElement: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: Element,
        args: {
          id: t.arg.int({ required: false }),
          status: t.arg({ type: ElementStatus, required: false }),
          name: t.arg.string({ required: false }),
          content: t.arg.string({ required: false }),
          explanation: t.arg.string({ required: false }),
          basePoints: t.arg.boolean({ required: false }),
          pointsMultiplier: t.arg.int({ required: false }),
          tags: t.arg.stringList({ required: false }),
        },
        resolve: async (_, args, ctx) => {
          // if element is edited, >= WRITE permissions on element required
          if (typeof args.id !== 'undefined' && args.id !== null) {
            const validAccess = await checkAccess(
              [
                {
                  elementId: args.id,
                  minimumPermissionLevel: DB.PermissionLevel.WRITE,
                },
              ],
              ctx
            )
            if (!validAccess) {
              return null
            }
          }

          return await ElementService.manipulateElement(
            { ...args, type: DB.ElementType.FLASHCARD },
            ctx
          )
        },
      }),

      manipulateChoicesQuestion: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: Element,
        args: {
          id: t.arg.int({ required: false }),
          status: t.arg({ type: ElementStatus, required: false }),
          type: t.arg({ required: true, type: ElementType }),
          name: t.arg.string({ required: false }),
          content: t.arg.string({ required: false }),
          explanation: t.arg.string({ required: false }),
          basePoints: t.arg.boolean({ required: false }),
          pointsMultiplier: t.arg.int({ required: false }),
          tags: t.arg.stringList({ required: false }),
          options: t.arg({
            type: OptionsChoicesInput,
          }),
        },
        resolve: async (_, args, ctx) => {
          // if element is edited, >= WRITE permissions on element required
          if (typeof args.id !== 'undefined' && args.id !== null) {
            const validAccess = await checkAccess(
              [
                {
                  elementId: args.id,
                  minimumPermissionLevel: DB.PermissionLevel.WRITE,
                },
              ],
              ctx
            )
            if (!validAccess) {
              return null
            }
          }

          return await ElementService.manipulateElement(args, ctx)
        },
      }),

      manipulateNumericalQuestion: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: Element,
        args: {
          id: t.arg.int({ required: false }),
          status: t.arg({ type: ElementStatus, required: false }),
          name: t.arg.string({ required: false }),
          content: t.arg.string({ required: false }),
          explanation: t.arg.string({ required: false }),
          basePoints: t.arg.boolean({ required: false }),
          pointsMultiplier: t.arg.int({ required: false }),
          tags: t.arg.stringList({ required: false }),
          options: t.arg({
            type: OptionsNumericalInput,
          }),
        },
        resolve: async (_, args, ctx) => {
          // if element is edited, >= WRITE permissions on element required
          if (typeof args.id !== 'undefined' && args.id !== null) {
            const validAccess = await checkAccess(
              [
                {
                  elementId: args.id,
                  minimumPermissionLevel: DB.PermissionLevel.WRITE,
                },
              ],
              ctx
            )
            if (!validAccess) {
              return null
            }
          }

          return await ElementService.manipulateElement(
            { ...args, type: DB.ElementType.NUMERICAL },
            ctx
          )
        },
      }),

      manipulateFreeTextQuestion: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: Element,
        args: {
          id: t.arg.int({ required: false }),
          status: t.arg({ type: ElementStatus, required: false }),
          name: t.arg.string({ required: false }),
          content: t.arg.string({ required: false }),
          explanation: t.arg.string({ required: false }),
          basePoints: t.arg.boolean({ required: false }),
          pointsMultiplier: t.arg.int({ required: false }),
          tags: t.arg.stringList({ required: false }),
          options: t.arg({
            type: OptionsFreeTextInput,
          }),
        },
        resolve: async (_, args, ctx) => {
          // if element is edited, >= WRITE permissions on element required
          if (typeof args.id !== 'undefined' && args.id !== null) {
            const validAccess = await checkAccess(
              [
                {
                  elementId: args.id,
                  minimumPermissionLevel: DB.PermissionLevel.WRITE,
                },
              ],
              ctx
            )
            if (!validAccess) {
              return null
            }
          }

          return await ElementService.manipulateElement(
            { ...args, type: DB.ElementType.FREE_TEXT },
            ctx
          )
        },
      }),

      manipulateSelectionQuestion: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: Element,
        args: {
          id: t.arg.int({ required: false }),
          status: t.arg({ type: ElementStatus, required: false }),
          name: t.arg.string({ required: false }),
          content: t.arg.string({ required: false }),
          explanation: t.arg.string({ required: false }),
          basePoints: t.arg.boolean({ required: false }),
          pointsMultiplier: t.arg.int({ required: false }),
          tags: t.arg.stringList({ required: false }),
          options: t.arg({
            type: OptionsSelectionInput,
          }),
        },
        resolve: async (_, args, ctx) => {
          // if element is edited, >= WRITE permissions on element required
          if (typeof args.id !== 'undefined' && args.id !== null) {
            const validAccess = await checkAccess(
              [
                {
                  elementId: args.id,
                  minimumPermissionLevel: DB.PermissionLevel.WRITE,
                },
              ],
              ctx
            )
            if (!validAccess) {
              return null
            }
          }

          return await ElementService.manipulateElement(
            { ...args, type: DB.ElementType.SELECTION },
            ctx
          )
        },
      }),

      manipulateCaseStudyQuestion: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: Element,
        args: {
          id: t.arg.int({ required: false }),
          status: t.arg({ type: ElementStatus, required: false }),
          name: t.arg.string({ required: false }),
          content: t.arg.string({ required: false }),
          explanation: t.arg.string({ required: false }),
          basePoints: t.arg.boolean({ required: false }),
          pointsMultiplier: t.arg.int({ required: false }),
          tags: t.arg.stringList({ required: false }),
          options: t.arg({
            type: OptionsCaseStudyInput,
          }),
        },
        resolve: async (_, args, ctx) => {
          // if element is edited, >= WRITE permissions on element required
          if (typeof args.id !== 'undefined' && args.id !== null) {
            const validAccess = await checkAccess(
              [
                {
                  elementId: args.id,
                  minimumPermissionLevel: DB.PermissionLevel.WRITE,
                },
              ],
              ctx
            )
            if (!validAccess) {
              return null
            }
          }

          return await ElementService.manipulateElement(
            { ...args, type: DB.ElementType.CASE_STUDY },
            ctx
          )
        },
      }),

      setActivityReviewStatus: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: ReviewStatus,
        args: {
          activityId: t.arg.string({ required: true }),
          activityType: t.arg({ type: ActivityType, required: true }),
          isReviewed: t.arg.boolean({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await ActivitiesService.setActivityReviewStatus(args, ctx)
        },
      }),

      applyElementBatchOperations: t.withAuth(asUserFullAccess).int({
        args: {
          elementIds: t.arg.intList({ required: true }),
          archive: t.arg.boolean({ required: true }),
          unarchive: t.arg.boolean({ required: true }),
          status: t.arg({ type: ElementStatus, required: false }),
          multiplier: t.arg.int({ required: false }),
          basePoints: t.arg.boolean({ required: false }),
          updateInstances: t.arg.boolean({ required: true }),
          updateTemplateInstances: t.arg.boolean({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await ElementService.applyElementBatchOperations(args, ctx)
        },
      }),

      shareElementsBatch: t.withAuth(asUserFullAccess).field({
        type: ElementBatchSharingResult,
        args: {
          elementIds: t.arg.intList({ required: true }),
          permissionLevel: t.arg({ type: PermissionLevel, required: true }),
          shortnameOrEmail: t.arg.string({ required: false }),
          userGroupId: t.arg.int({ required: false }),
        },
        resolve: async (_, args, ctx) => {
          return await SharingService.shareElementsBatch(args, ctx)
        },
      }),

      applyActivityBatchOperations: t.withAuth(asUserFullAccess).int({
        args: {
          activityIds: t.arg.stringList({ required: true }),
          multiplier: t.arg.int({ required: false }),
          courseId: t.arg.string({ required: false }),
          basePoints: t.arg.int({ required: false }),
          correctnessPoints: t.arg.int({ required: false }),
          bonusPoints: t.arg.int({ required: false }),
          timeToZeroBonus: t.arg.int({ required: false }),
        },
        resolve: async (_, args, ctx) => {
          return await ActivitiesService.applyActivityBatchOperations(args, ctx)
        },
      }),

      updateElementInstances: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: [ElementInstance],
        args: {
          elementId: t.arg.int({ required: true }),
          includeTemplates: t.arg.boolean({ required: true }),
        },
        resolve: withPermission(
          (args) => ({ elementId: args.elementId }),
          DB.PermissionLevel.WRITE,
          async (_, args, ctx) => {
            return await ElementService.updateElementInstances(
              args,
              ctx.prisma,
              ctx.emitter,
              ctx.user.sub
            )
          }
        ),
      }),

      flagOutdatedElementInstances: t.withAuth(asUserFullAccess).boolean({
        nullable: true,
        args: { elementId: t.arg.int({ required: true }) },
        resolve: withPermission(
          (args) => ({ elementId: args.elementId }),
          DB.PermissionLevel.WRITE,
          async (_, args, ctx) => {
            return await ElementService.flagOutdatedElementInstances(
              args,
              ctx.prisma,
              ctx.emitter
            )
          }
        ),
      }),

      createCourse: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: Course,
        args: {
          ...courseCreationArgs,
          isGamificationEnabled: t.arg.boolean({ required: true }),
          sourceCourseId: t.arg.string({ required: false }),
          duplicateLiveQuizzes: t.arg.boolean({ required: false }),
          duplicatePracticeQuizzes: t.arg.boolean({ required: false }),
          duplicateMicrolearnings: t.arg.boolean({ required: false }),
          duplicateGroupActivities: t.arg.boolean({ required: false }),
        },
        resolve: async (_, args, ctx) => {
          if (!args.sourceCourseId) {
            return await CourseService.createCourse(args, ctx)
          }

          return await withPermission<
            unknown,
            typeof args,
            Awaited<ReturnType<typeof CourseDuplicationService.duplicateCourse>>
          >(
            (duplicationArgs) => ({
              courseId: duplicationArgs.sourceCourseId!,
            }),
            DB.PermissionLevel.ADMIN,
            async (_root, duplicationArgs, duplicationCtx) =>
              CourseDuplicationService.duplicateCourse(
                duplicationArgs,
                duplicationCtx
              )
          )(_, args, ctx)
        },
      }),

      startCourseDuplication: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: CourseDuplicationStatus,
        args: {
          ...courseCreationArgs,
          isGamificationEnabled: t.arg.boolean({ required: false }),
          sourceCourseId: t.arg.string({ required: true }),
          duplicateLiveQuizzes: t.arg.boolean({ required: false }),
          duplicatePracticeQuizzes: t.arg.boolean({ required: false }),
          duplicateMicrolearnings: t.arg.boolean({ required: false }),
          duplicateGroupActivities: t.arg.boolean({ required: false }),
        },
        resolve: withPermission(
          (args) => ({ courseId: args.sourceCourseId }),
          DB.PermissionLevel.ADMIN,
          async (_, args, ctx) => {
            return await CourseDuplicationService.startCourseDuplication(
              args,
              ctx
            )
          }
        ),
      }),

      updateCourseSettings: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: Course,
        args: {
          id: t.arg.string({ required: true }),
          name: t.arg.string({ required: false }),
          displayName: t.arg.string({ required: false }),
          description: t.arg.string({ required: false }),
          color: t.arg.string({ required: false }),
          startDate: t.arg({ type: 'Date', required: false }),
          endDate: t.arg({ type: 'Date', required: false }),
          isGroupCreationEnabled: t.arg.boolean({ required: false }),
          groupDeadlineDate: t.arg({ type: 'Date', required: false }),
          language: t.arg({ type: LocaleType, required: true }),
          notificationEmail: t.arg.string({
            required: false,
            validate: { email: false },
          }),
          isGamificationEnabled: t.arg.boolean({ required: false }),
        },
        resolve: withPermission(
          (args) => ({ courseId: args.id }),
          DB.PermissionLevel.WRITE,
          async (_, args, ctx) => {
            return await CourseService.updateCourseSettings(args, ctx)
          }
        ),
      }),

      saveChatbotRevision: t.withAuth(asChatbotAuthor).field({
        nullable: true,
        type: Chatbot,
        args: {
          chatbotId: t.arg.string({ required: true }),
          expectedRevisionVersion: t.arg.int({
            required: true,
            validate: { min: 0 },
          }),
          input: t.arg({
            type: ChatbotRevisionSaveInputRef,
            required: true,
          }),
        },
        resolve: async (_, args, ctx) =>
          ChatbotsService.saveChatbotRevision(args, ctx),
      }),

      updateChatbotExamSchedule: t.withAuth(asChatbotAuthor).field({
        nullable: true,
        type: ChatbotExamSchedule,
        args: {
          chatbotId: t.arg.string({ required: true }),
          opensAt: t.arg({ type: 'Date', required: false }),
          closesAt: t.arg({ type: 'Date', required: false }),
          durationMinutes: t.arg.int({ required: false }),
        },
        resolve: async (_, args, ctx) =>
          ChatbotsService.updateChatbotExamSchedule(args, ctx),
      }),

      adjustChatbotExamSchedule: t.withAuth(asChatbotAuthor).field({
        nullable: true,
        type: ChatbotExamSchedule,
        args: {
          chatbotId: t.arg.string({ required: true }),
          action: t.arg({ type: ChatbotExamScheduleAction, required: true }),
          minutes: t.arg.int({ required: false }),
        },
        resolve: async (_, args, ctx) =>
          ChatbotsService.adjustChatbotExamSchedule(args, ctx),
      }),

      submitChatbotRevision: t.withAuth(asChatbotAuthor).field({
        nullable: true,
        type: Chatbot,
        args: {
          chatbotId: t.arg.string({ required: true }),
          expectedRevisionVersion: t.arg.int({
            required: true,
            validate: { min: 0 },
          }),
          useCase: t.arg.string({
            required: true,
            validate: { minLength: 1, maxLength: 2000 },
          }),
          expectedStudentCount: t.arg.int({
            required: true,
            validate: { min: 1 },
          }),
        },
        resolve: async (_, args, ctx) =>
          ChatbotsService.submitChatbotRevision(args, ctx),
      }),

      withdrawChatbotRevision: t.withAuth(asChatbotAuthor).field({
        nullable: true,
        type: Chatbot,
        args: {
          chatbotId: t.arg.string({ required: true }),
          expectedRevisionVersion: t.arg.int({
            required: true,
            validate: { min: 0 },
          }),
        },
        resolve: async (_, args, ctx) =>
          ChatbotsService.withdrawChatbotRevision(args, ctx),
      }),

      approveChatbotRevision: t.withAuth(asAdmin).field({
        nullable: true,
        type: Chatbot,
        args: {
          id: t.arg.string({ required: true }),
          expectedRevisionVersion: t.arg.int({
            required: true,
            validate: { min: 0 },
          }),
        },
        resolve: async (_, args, ctx) =>
          ChatbotsService.approveChatbotRevision(args, ctx),
      }),

      rejectChatbotRevision: t.withAuth(asAdmin).field({
        nullable: true,
        type: Chatbot,
        args: {
          id: t.arg.string({ required: true }),
          expectedRevisionVersion: t.arg.int({
            required: true,
            validate: { min: 0 },
          }),
          comment: t.arg.string({
            required: true,
            validate: { minLength: 1, regex: /\S/ },
          }),
        },
        resolve: async (_, args, ctx) =>
          ChatbotsService.rejectChatbotRevision(args, ctx),
      }),

      setChatAccountUsageBudgets: t.withAuth(asAdmin).field({
        nullable: true,
        type: ChatAccountUsageOverviewRef,
        args: {
          ownerId: t.arg.string({ required: true }),
          baseBudgetCredits: t.arg.float({ required: true }),
          advancedBudgetCredits: t.arg.float({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await ChatAccountUsageService.setChatAccountUsageBudgets(
            args,
            ctx
          )
        },
      }),

      createChatbot: t.withAuth(asChatbotAuthor).field({
        type: Chatbot,
        args: {
          name: t.arg.string({
            required: true,
            validate: { minLength: 1 },
          }),
          description: t.arg.string({ required: false }),
          avatar: t.arg.string({ required: false }),
          courseId: t.arg.string({ required: true }),
          disclaimerTitle: t.arg.string({ required: false }),
          disclaimerIntroText: t.arg.string({ required: false }),
        },
        resolve: async (_, args, ctx) => {
          return await ChatbotsService.createChatbot(args, ctx)
        },
      }),

      approveResponseExample: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: ResponseExampleSet,
        args: {
          id: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await ResponseExamplesService.approveResponseExample(args, ctx)
        },
      }),

      captureResponseExample: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: CaptureResponseExampleResult,
        args: {
          chatbotId: t.arg.string({ required: true }),
          receipt: t.arg.string({ required: true }),
          question: t.arg.string({ required: true }),
          answer: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await ResponseExamplesService.captureResponseExample(args, ctx)
        },
      }),

      editAndApproveResponseExample: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: ResponseExampleSet,
        args: {
          id: t.arg.string({ required: true }),
          chatMode: t.arg.string({ required: true }),
          studentMessage: t.arg.string({ required: true }),
          referenceAnswer: t.arg.string({ required: true }),
          responseStyle: t.arg({ type: ResponseExampleStyle, required: true }),
          expectedUpdatedAt: t.arg({ type: 'Date', required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await ResponseExamplesService.editAndApproveResponseExample(
            args,
            ctx
          )
        },
      }),

      rejectResponseExample: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: ResponseExampleSet,
        args: {
          id: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await ResponseExamplesService.rejectResponseExample(args, ctx)
        },
      }),

      updateWeeklyTimelineEntriesCourse: t.withAuth(asUserFullAccess).boolean({
        nullable: true,
        args: { courseId: t.arg.string({ required: true }) },
        resolve: withPermission(
          (args) => ({ courseId: args.courseId }),
          DB.PermissionLevel.READ,
          async (_, args, ctx) => {
            return await ParticipantService.updateWeeklyTimelineEntriesCourse(
              args,
              ctx.prisma
            )
          }
        ),
      }),

      toggleArchiveCourse: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: Course,
        args: {
          id: t.arg.string({ required: true }),
          isArchived: t.arg.boolean({ required: true }),
        },
        resolve: withPermission(
          (args) => ({ courseId: args.id }),
          DB.PermissionLevel.ADMIN,
          async (_, args, ctx) => {
            return await CourseService.toggleArchiveCourse(args, ctx)
          }
        ),
      }),

      updateTagOrdering: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: [Tag],
        args: {
          originIx: t.arg.int({ required: true }),
          targetIx: t.arg.int({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await ElementService.updateTagOrdering(args, ctx)
        },
      }),

      deleteLiveQuiz: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: LiveQuiz,
        args: { id: t.arg.string({ required: true }) },
        resolve: withPermission(
          (args) => ({ liveQuizId: args.id }),
          DB.PermissionLevel.ADMIN,
          async (_, args, ctx) => {
            return await LiveQuizService.deleteLiveQuiz(args, ctx)
          }
        ),
      }),

      resetAssessmentLiveQuiz: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: ActivityInfo,
        args: { id: t.arg.string({ required: true }) },
        resolve: withPermission(
          (args) => ({ liveQuizId: args.id }),
          DB.PermissionLevel.ADMIN,
          async (_, args, ctx) => {
            return await LiveQuizService.resetAssessmentLiveQuiz(args, ctx)
          }
        ),
      }),

      createAssessmentParticipantInvitations: t
        .withAuth(asUserFullAccess)
        .field({
          nullable: true,
          type: CreateAssessmentParticipantInvitationsPayload,
          args: {
            courseId: t.arg.string({ required: true }),
            invitations: t.arg({
              type: [AssessmentParticipantInvitationInput],
              required: true,
              validate: {
                minLength: 1,
                maxLength:
                  ParticipantInvitationService.MAX_PARTICIPANT_INVITATION_IMPORT_SIZE,
              },
            }),
          },
          resolve: withPermission(
            (args) => ({ courseId: args.courseId }),
            DB.PermissionLevel.ADMIN,
            async (_, args, ctx) => {
              return await ParticipantInvitationService.createAssessmentParticipantInvitations(
                args,
                ctx
              )
            }
          ),
        }),

      setAssessmentParticipantInvitationExtraTime: t
        .withAuth(asUserFullAccess)
        .field({
          nullable: true,
          type: AssessmentParticipantInvitation,
          args: {
            courseId: t.arg.string({ required: true }),
            invitationId: t.arg.int({ required: true }),
            extraTimeMinutes: t.arg.int({
              required: false,
              validate: {
                min: 1,
                max: ParticipantInvitationService.MAX_EXTRA_TIME_MINUTES,
              },
            }),
          },
          resolve: withPermission(
            (args) => ({ courseId: args.courseId }),
            DB.PermissionLevel.ADMIN,
            async (_, args, ctx) => {
              return await ParticipantInvitationService.setAssessmentParticipantInvitationExtraTime(
                args,
                ctx
              )
            }
          ),
        }),

      deletePendingAssessmentParticipantInvitation: t
        .withAuth(asUserFullAccess)
        .field({
          nullable: true,
          type: AssessmentParticipantInvitation,
          args: {
            courseId: t.arg.string({ required: true }),
            invitationId: t.arg.int({ required: true }),
          },
          resolve: withPermission(
            (args) => ({ courseId: args.courseId }),
            DB.PermissionLevel.ADMIN,
            async (_, args, ctx) => {
              return await ParticipantInvitationService.deletePendingAssessmentParticipantInvitation(
                args,
                ctx
              )
            }
          ),
        }),

      correctAssessmentPointsInstance: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: PointCorrection,
        args: {
          instanceId: t.arg.int({ required: true }),
          awardBasePoints: t.arg.boolean({ required: false }),
          awardCorrectnessPoints: t.arg.boolean({ required: false }),
          awardBonusPoints: t.arg.boolean({ required: false }),
          deductBasePoints: t.arg.boolean({ required: false }),
          deductCorrectnessPoints: t.arg.boolean({ required: false }),
          deductBonusPoints: t.arg.boolean({ required: false }),
          reason: t.arg.string({ required: true }),
          studentReason: t.arg.string({ required: true }),
          scope: t.arg({ type: PointCorrectionType, required: true }),
          participantId: t.arg.string({ required: false }),
          participantIds: t.arg.stringList({ required: false }),
        },
        resolve: async (_, args, ctx) => {
          return await CourseService.correctAssessmentPointsInstance(args, ctx)
        },
      }),

      correctAssessmentPointsLiveQuiz: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: PointCorrection,
        args: {
          liveQuizId: t.arg.string({ required: true }),
          awardBasePoints: t.arg.boolean({ required: false }),
          awardCorrectnessPoints: t.arg.boolean({ required: false }),
          awardBonusPoints: t.arg.boolean({ required: false }),
          deductBasePoints: t.arg.boolean({ required: false }),
          deductCorrectnessPoints: t.arg.boolean({ required: false }),
          deductBonusPoints: t.arg.boolean({ required: false }),
          reason: t.arg.string({ required: true }),
          studentReason: t.arg.string({ required: true }),
          scope: t.arg({ type: PointCorrectionType, required: true }),
          participantId: t.arg.string({ required: false }),
          participantIds: t.arg.stringList({ required: false }),
        },
        resolve: async (_, args, ctx) => {
          return await CourseService.correctAssessmentPointsLiveQuiz(args, ctx)
        },
      }),

      changeActivityName: t.withAuth(asUserFullAccess).boolean({
        nullable: true,
        args: {
          id: t.arg.string({ required: true }),
          type: t.arg({ required: true, type: ActivityType }),
          name: t.arg.string({ required: true }),
          displayName: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          if (args.type === ActivityTypeEnum.LIVE_QUIZ) {
            const validAccess = await checkAccess(
              [
                {
                  liveQuizId: args.id,
                  minimumPermissionLevel: DB.PermissionLevel.WRITE,
                },
              ],
              ctx
            )
            if (!validAccess) {
              return null
            }

            return await LiveQuizService.changeLiveQuizName(args, ctx)
          } else if (args.type === ActivityTypeEnum.PRACTICE_QUIZ) {
            const validAccess = await checkAccess(
              [
                {
                  practiceQuizId: args.id,
                  minimumPermissionLevel: DB.PermissionLevel.WRITE,
                },
              ],
              ctx
            )
            if (!validAccess) {
              return null
            }

            return await PracticeQuizService.changePracticeQuizName(args, ctx)
          } else if (args.type === ActivityTypeEnum.MICRO_LEARNING) {
            const validAccess = await checkAccess(
              [
                {
                  microLearningId: args.id,
                  minimumPermissionLevel: DB.PermissionLevel.WRITE,
                },
              ],
              ctx
            )
            if (!validAccess) {
              return null
            }

            return await MicroLearningService.changeMicroLearningName(args, ctx)
          } else if (args.type === ActivityTypeEnum.GROUP_ACTIVITY) {
            const validAccess = await checkAccess(
              [
                {
                  groupActivityId: args.id,
                  minimumPermissionLevel: DB.PermissionLevel.WRITE,
                },
              ],
              ctx
            )
            if (!validAccess) {
              return null
            }

            return await GroupService.changeGroupActivityName(args, ctx)
          }
          return null
        },
      }),

      getFileUploadSas: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: FileUploadSAS,
        args: {
          fileName: t.arg.string({ required: true }),
          contentType: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await ElementService.getFileUploadSas(args, ctx)
        },
      }),

      changeShortname: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: User,
        args: { shortname: t.arg.string({ required: true }) },
        resolve: async (_, args, ctx) => {
          return await AccountService.changeShortname(args, ctx)
        },
      }),

      changeEmailSettings: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: User,
        args: { projectUpdates: t.arg.boolean({ required: true }) },
        resolve: async (_, args, ctx) => {
          return await AccountService.changeEmailSettings(args, ctx)
        },
      }),

      changeInitialSettings: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: User,
        args: {
          shortname: t.arg.string({ required: true }),
          locale: t.arg({ type: LocaleType, required: true }),
          sendUpdates: t.arg.boolean({ required: true }),
          seedDemoElements: t.arg.boolean({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await AccountService.changeInitialSettings(args, ctx)
        },
      }),

      setBetaEnrollment: t.withAuth(asUserFullAccess).field({
        type: BetaEnrollmentCapability,
        args: { enabled: t.arg.boolean({ required: true }) },
        resolve: async (_, args, ctx) => {
          return await BetaEnrollmentService.setBetaEnrollment(args, ctx)
        },
      }),

      grantPrivatePreviewAccess: t.withAuth(asAdmin).int({
        nullable: true,
        args: { email: t.arg.string({ required: true }) },
        resolve: async (_, args, ctx) => {
          return await AccountService.grantPrivatePreviewAccess(args, ctx)
        },
      }),

      createKb: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: KB,
        args: {
          name: t.arg.string({ required: true }),
          description: t.arg.string({ required: false }),
          domainPolicyId: t.arg.string({ required: false }),
          domainPolicyVersion: t.arg.int({ required: false }),
          domainPolicyLanguage: t.arg.string({ required: false }),
        },
        resolve: async (_, args, ctx) => {
          return await KnowledgeService.createKb(args, ctx)
        },
      }),

      updateKb: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: KB,
        args: {
          id: t.arg.id({ required: true }),
          name: t.arg.string({ required: false }),
          description: t.arg.string({ required: false }),
          domainPolicyId: t.arg.string({ required: false }),
          domainPolicyVersion: t.arg.int({ required: false }),
          domainPolicyLanguage: t.arg.string({ required: false }),
        },
        resolve: async (_, args, ctx) => {
          return await KnowledgeService.updateKb(args, ctx)
        },
      }),

      deleteKb: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: KB,
        args: { id: t.arg.id({ required: true }) },
        resolve: async (_, args, ctx) => {
          return await KnowledgeService.deleteKb(args, ctx)
        },
      }),

      attachKbToChatbot: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: KBChatbotBinding,
        args: {
          kbId: t.arg.id({ required: true }),
          chatbotId: t.arg.id({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await KnowledgeService.attachKbToChatbot(args, ctx)
        },
      }),

      detachKbFromChatbot: t.withAuth(asUserFullAccess).boolean({
        nullable: false,
        args: {
          kbId: t.arg.id({ required: true }),
          chatbotId: t.arg.id({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await KnowledgeService.detachKbFromChatbot(args, ctx)
        },
      }),

      requestKbFileUpload: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: KBFileUpload,
        args: {
          kbId: t.arg.id({ required: true }),
          fileName: t.arg.string({ required: true }),
          contentType: t.arg.string({ required: true }),
          sizeBytes: t.arg.int({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await KnowledgeService.requestKbFileUpload(args, ctx)
        },
      }),

      confirmKbFileUpload: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: KBResource,
        args: {
          kbId: t.arg.id({ required: true }),
          blobName: t.arg.string({ required: true }),
          title: t.arg.string({ required: true }),
          originalFilename: t.arg.string({ required: true }),
          mimeType: t.arg.string({ required: true }),
          sizeBytes: t.arg.int({ required: true }),
          materialType: t.arg({
            type: KBResourceMaterialType,
            required: false,
          }),
        },
        resolve: async (_, args, ctx) => {
          return await KnowledgeService.confirmKbFileUpload(args, ctx)
        },
      }),

      requestKbFileReplacement: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: KBFileUpload,
        args: {
          kbId: t.arg.id({ required: true }),
          resourceId: t.arg.id({ required: true }),
          fileName: t.arg.string({ required: true }),
          contentType: t.arg.string({ required: true }),
          sizeBytes: t.arg.int({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await KnowledgeService.requestKbFileReplacement(args, ctx)
        },
      }),

      confirmKbFileReplacement: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: KBResource,
        args: {
          kbId: t.arg.id({ required: true }),
          resourceId: t.arg.id({ required: true }),
          blobName: t.arg.string({ required: true }),
          originalFilename: t.arg.string({ required: true }),
          mimeType: t.arg.string({ required: true }),
          sizeBytes: t.arg.int({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await KnowledgeService.confirmKbFileReplacement(args, ctx)
        },
      }),

      createKbUrlResource: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: KBResource,
        args: {
          kbId: t.arg.id({ required: true }),
          url: t.arg.string({ required: true }),
          title: t.arg.string({ required: true }),
          materialType: t.arg({
            type: KBResourceMaterialType,
            required: false,
          }),
        },
        resolve: async (_, args, ctx) => {
          return await KnowledgeService.createKbUrlResource(args, ctx)
        },
      }),

      deleteKbResource: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: KBResource,
        args: { id: t.arg.id({ required: true }) },
        resolve: async (_, args, ctx) => {
          return await KnowledgeService.deleteKbResource(args, ctx)
        },
      }),

      deleteKbResources: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: [KBResource],
        args: {
          kbId: t.arg.id({ required: true }),
          ids: t.arg.stringList({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await KnowledgeService.deleteKbResources(args, ctx)
        },
      }),

      ingestKbResource: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: KBResource,
        args: { id: t.arg.id({ required: true }) },
        resolve: async (_, args, ctx) => {
          return await KnowledgeService.ingestKbResource(args, ctx)
        },
      }),

      ingestAllKbResources: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: KBIngestAllResult,
        args: { kbId: t.arg.id({ required: true }) },
        resolve: async (_, args, ctx) => {
          return await KnowledgeService.ingestAllKbResources(args, ctx)
        },
      }),

      updateKbResourceMaterialType: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: KBResource,
        args: {
          id: t.arg.id({ required: true }),
          materialType: t.arg({
            type: KBResourceMaterialType,
            required: true,
          }),
        },
        resolve: async (_, args, ctx) => {
          return await KnowledgeService.updateKbResourceMaterialType(args, ctx)
        },
      }),

      rebuildKbKnowledgeGraph: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: KBKnowledgeGraphConfigType,
        args: {
          kbId: t.arg.id({ required: true }),
          qualityTier: t.arg({ type: KBGraphQualityTier, required: false }),
        },
        resolve: async (_, args, ctx) => {
          return await KnowledgeService.rebuildKbKnowledgeGraph(args, ctx)
        },
      }),

      rebuildKbKnowledgeGraphWithDomain: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: KBKnowledgeGraphConfigType,
        args: {
          kbId: t.arg.id({ required: true }),
          qualityTier: t.arg({ type: KBGraphQualityTier, required: false }),
          // The subject area and language belong to the knowledge base, so the
          // build reads them there rather than accepting them per request. This
          // mutation still differs from the plain rebuild by reporting the
          // domain the resulting build runs with.
          focusTopic: t.arg.string({ required: false }),
        },
        resolve: async (_, args, ctx) => {
          return await KnowledgeService.rebuildKbKnowledgeGraph(args, ctx)
        },
      }),

      setKbKnowledgeGraphEnabled: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: KBKnowledgeGraphConfigType,
        args: {
          kbId: t.arg.id({ required: true }),
          enabled: t.arg.boolean({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await KnowledgeService.setKbKnowledgeGraphEnabled(args, ctx)
        },
      }),

      setKbKnowledgeGraphImportedContent: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: KBKnowledgeGraphConfigType,
        args: {
          kbId: t.arg.id({ required: true }),
          included: t.arg.boolean({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await KnowledgeService.setKbKnowledgeGraphImportedContent(
            args,
            ctx
          )
        },
      }),

      startElementGeneration: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: ElementGenerationBuildRef,
        args: {
          input: t.arg({
            type: StartElementGenerationInputRef,
            required: true,
          }),
        },
        resolve: async (_, { input }, ctx) => {
          return await elementGenerationGraphQLResult(
            ElementGenerationService.startElementGeneration(input, ctx)
          )
        },
      }),

      reviewElementGeneration: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: ElementGenerationBuildRef,
        args: {
          input: t.arg({
            type: ReviewElementGenerationInputRef,
            required: true,
          }),
        },
        resolve: async (_, { input }, ctx) => {
          return await elementGenerationGraphQLResult(
            ElementGenerationService.reviewElementGeneration(
              input.gate,
              input,
              ctx
            )
          )
        },
      }),

      updateGeneratedElementDraft: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: GeneratedElementDraftRef,
        args: {
          input: t.arg({
            type: UpdateGeneratedElementDraftInputRef,
            required: true,
          }),
        },
        resolve: async (_, { input }, ctx) => {
          return await elementGenerationGraphQLResult(
            ElementGenerationService.updateGeneratedElementDraft(input, ctx)
          )
        },
      }),

      duplicateGeneratedElementDraft: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: GeneratedElementDraftRef,
        args: {
          input: t.arg({
            type: GeneratedElementDraftInputRef,
            required: true,
          }),
        },
        resolve: async (_, { input }, ctx) => {
          return await elementGenerationGraphQLResult(
            ElementGenerationService.duplicateGeneratedElementDraft(
              input.draftId,
              ctx
            )
          )
        },
      }),

      setGeneratedElementDecision: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: GeneratedElementDraftRef,
        args: {
          input: t.arg({
            type: SetGeneratedElementDecisionInputRef,
            required: true,
          }),
        },
        resolve: async (_, { input }, ctx) => {
          return await elementGenerationGraphQLResult(
            ElementGenerationService.setGeneratedElementDecision(
              input.draftId,
              input.decision,
              ctx,
              input.note
            )
          )
        },
      }),

      keepGeneratedElementDraft: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: GeneratedElementDraftRef,
        args: {
          draftId: t.arg.id({
            required: true,
            validate: { schema: z.string().guid() },
          }),
          expectedRevision: t.arg.int({
            required: true,
            validate: { min: 0 },
          }),
          status: t.arg({ type: ElementStatus, required: true }),
          type: t.arg({ type: GeneratableElementType, required: true }),
          name: t.arg.string({
            required: true,
            validate: { minLength: 1, maxLength: 500 },
          }),
          content: t.arg.string({
            required: true,
            validate: { minLength: 1, maxLength: 20_000 },
          }),
          explanation: t.arg.string({
            required: false,
            validate: { maxLength: 20_000 },
          }),
          basePoints: t.arg.boolean({ required: true }),
          pointsMultiplier: t.arg.int({
            required: true,
            validate: { min: 1 },
          }),
          tags: t.arg.stringList({
            required: false,
            validate: { maxLength: 20 },
          }),
          tagSelection: t.arg({
            type: GeneratedElementTagSelectionInputRef,
            required: false,
          }),
          choiceIds: t.arg.idList({
            required: false,
            validate: { maxLength: 10 },
          }),
          options: t.arg({ type: OptionsChoicesInput, required: false }),
        },
        resolve: async (_, args, ctx) => {
          return await elementGenerationGraphQLResult(
            ElementGenerationService.keepGeneratedElementDraft(args, ctx)
          )
        },
      }),

      saveGeneratedElements: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: ElementGenerationSaveResultRef,
        args: {
          input: t.arg({
            type: ElementGenerationBuildInputRef,
            required: true,
          }),
        },
        resolve: async (_, { input }, ctx) => {
          return await elementGenerationGraphQLResult(
            ElementGenerationService.saveGeneratedElements(input.buildId, ctx)
          )
        },
      }),

      retryElementGeneration: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: ElementGenerationBuildRef,
        args: {
          input: t.arg({
            type: ElementGenerationBuildInputRef,
            required: true,
          }),
        },
        resolve: async (_, { input }, ctx) => {
          return await elementGenerationGraphQLResult(
            ElementGenerationService.retryElementGeneration(input.buildId, ctx)
          )
        },
      }),

      publishIncompleteElementGeneration: t.withAuth(asUserFullAccess).field({
        nullable: false,
        type: ElementGenerationBuildRef,
        args: {
          input: t.arg({
            type: PublishIncompleteElementGenerationInputRef,
            required: true,
          }),
        },
        resolve: async (_, { input }, ctx) => {
          return await elementGenerationGraphQLResult(
            ElementGenerationService.publishIncompleteElementGeneration(
              input.buildId,
              input.warningsAcknowledged,
              ctx
            )
          )
        },
      }),

      setAiFeatures: t.withAuth(asAdmin).int({
        nullable: true,
        args: {
          email: t.arg.string({ required: true }),
          enabled: t.arg.boolean({ required: true }),
          tier: t.arg({ type: AiSubscriptionTier }),
          costCenter: t.arg.string(),
        },
        resolve: async (_, args, ctx) => {
          return await AccountService.setAiFeatures(args, ctx)
        },
      }),

      createAnswerCollection: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: AnswerCollection,
        args: {
          name: t.arg.string({ required: true }),
          description: t.arg.string({ required: true }),
          answers: t.arg.stringList({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await ResourcesService.createAnswerCollection(args, ctx)
        },
      }),

      duplicateAnswerCollection: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: AnswerCollection,
        args: { id: t.arg.int({ required: true }) },
        resolve: withPermission(
          (args) => ({ answerCollectionId: args.id }),
          DB.PermissionLevel.READ,
          async (_, args, ctx) => {
            return await ResourcesService.duplicateAnswerCollection(args, ctx)
          }
        ),
      }),

      modifyAnswerCollection: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: AnswerCollection,
        args: {
          id: t.arg.int({ required: true }),
          name: t.arg.string({ required: false }),
          description: t.arg.string({ required: false }),
        },
        resolve: withPermission(
          (args) => ({ answerCollectionId: args.id }),
          DB.PermissionLevel.WRITE,
          async (_, args, ctx) => {
            return await ResourcesService.modifyAnswerCollection(args, ctx)
          }
        ),
      }),

      editAnswerCollectionEntry: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: AnswerCollectionEntry,
        args: {
          id: t.arg.int({ required: true }),
          value: t.arg.string({ required: true }),
          collectionId: t.arg.int({ required: true }),
        },
        resolve: withPermission(
          (args) => ({ answerCollectionId: args.collectionId }),
          DB.PermissionLevel.WRITE,
          async (_, args, ctx) => {
            return await ResourcesService.editAnswerCollectionEntry(args, ctx)
          }
        ),
      }),

      deleteAnswerCollectionEntry: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: 'Int',
        args: {
          id: t.arg.int({ required: true }),
          collectionId: t.arg.int({ required: true }),
        },
        resolve: withPermission(
          (args) => ({ answerCollectionId: args.collectionId }),
          DB.PermissionLevel.WRITE,
          async (_, args, ctx) => {
            return await ResourcesService.deleteAnswerCollectionEntry(args, ctx)
          }
        ),
      }),

      addAnswerCollectionOption: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: AnswerCollectionEntry,
        args: {
          collectionId: t.arg.int({ required: true }),
          value: t.arg.string({ required: true }),
        },
        resolve: withPermission(
          (args) => ({ answerCollectionId: args.collectionId }),
          DB.PermissionLevel.WRITE,
          async (_, args, ctx) => {
            return await ResourcesService.addAnswerCollectionOption(args, ctx)
          }
        ),
      }),

      createUserGroup: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: UserGroup,
        args: {
          name: t.arg.string({ required: true }),
          members: t.arg({ type: [UserGroupMembersInput], required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await SharingService.createUserGroup(args, ctx)
        },
      }),

      leaveUserGroup: t.withAuth(asUserFullAccess).boolean({
        args: { groupId: t.arg.int({ required: true }) },
        resolve: async (_, args, ctx) => {
          return await SharingService.leaveUserGroup(args, ctx)
        },
      }),

      deleteUserGroup: t.withAuth(asUserFullAccess).boolean({
        args: { groupId: t.arg.int({ required: true }) },
        resolve: async (_, args, ctx) => {
          return await SharingService.deleteUserGroup(args, ctx)
        },
      }),

      promoteGroupMemberToAdmin: t.withAuth(asUserFullAccess).boolean({
        args: {
          groupId: t.arg.int({ required: true }),
          memberId: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await SharingService.promoteGroupMemberToAdmin(args, ctx)
        },
      }),

      demoteGroupAdminToMember: t.withAuth(asUserFullAccess).boolean({
        args: {
          groupId: t.arg.int({ required: true }),
          adminId: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await SharingService.demoteGroupAdminToMember(args, ctx)
        },
      }),

      removeUserFromGroup: t.withAuth(asUserFullAccess).boolean({
        args: {
          groupId: t.arg.int({ required: true }),
          userId: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await SharingService.removeUserFromGroup(args, ctx)
        },
      }),

      changeUserGroupName: t.withAuth(asUserFullAccess).boolean({
        args: {
          id: t.arg.int({ required: true }),
          name: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await SharingService.changeUserGroupName(args, ctx)
        },
      }),

      transferGroupOwnership: t.withAuth(asUserFullAccess).boolean({
        args: {
          id: t.arg.int({ required: true }),
          newOwnerId: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await SharingService.transferGroupOwnership(args, ctx)
        },
      }),

      addUserToUserGroup: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: UserInfo,
        args: {
          groupId: t.arg.int({ required: true }),
          shortnameOrEmail: t.arg.string({ required: true }),
          asAdmin: t.arg.boolean({ required: false }),
        },
        resolve: async (_, args, ctx) => {
          return await SharingService.addUserToUserGroup(args, ctx)
        },
      }),

      resolveActivityLogEntry: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: ActivityLogEntry,
        args: { id: t.arg.int({ required: true }) },
        resolve: async (_, __, ___) => {
          return null

          // TODO: implement resolveActivityLogEntry
          // how to do permissions smartly here? permission on the source object ADMIN or higher?
          // return await SharingService.resolveActivityLogEntry(args, ctx)
        },
      }),

      addActivityMessage: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: ActivityLogEntry,
        args: {
          objectId: t.arg.string({ required: true }),
          objectType: t.arg({ type: ObjectType, required: true }),
          message: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          // activity entries are not supported for catalog collections and user groups
          if (
            args.objectType === DB.ObjectType.CATALOG_COLLECTION ||
            args.objectType === DB.ObjectType.USER_GROUP
          ) {
            return null
          }

          // >= READ permissions on the object required
          const validAccess = await checkAccess(
            [
              ...(args.objectType === DB.ObjectType.ANSWER_COLLECTION
                ? [
                    {
                      answerCollectionId: parseInt(args.objectId),
                      minimumPermissionLevel: DB.PermissionLevel.READ,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.ELEMENT
                ? [
                    {
                      elementId: parseInt(args.objectId),
                      minimumPermissionLevel: DB.PermissionLevel.READ,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.COURSE
                ? [
                    {
                      courseId: args.objectId,
                      minimumPermissionLevel: DB.PermissionLevel.READ,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.LIVE_QUIZ
                ? [
                    {
                      liveQuizId: args.objectId,
                      minimumPermissionLevel: DB.PermissionLevel.READ,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.PRACTICE_QUIZ
                ? [
                    {
                      practiceQuizId: args.objectId,
                      minimumPermissionLevel: DB.PermissionLevel.READ,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.MICRO_LEARNING
                ? [
                    {
                      microLearningId: args.objectId,
                      minimumPermissionLevel: DB.PermissionLevel.READ,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.GROUP_ACTIVITY
                ? [
                    {
                      groupActivityId: args.objectId,
                      minimumPermissionLevel: DB.PermissionLevel.READ,
                    },
                  ]
                : []),
            ],
            ctx
          )
          if (!validAccess) {
            return null
          }

          return await SharingService.addActivityMessage(args, ctx)
        },
      }),

      deleteActivityMessage: t.withAuth(asUserFullAccess).boolean({
        args: { id: t.arg.int({ required: true }) },
        resolve: async (_, args, ctx) => {
          return await SharingService.deleteActivityMessage(
            { messageId: args.id },
            ctx
          )
        },
      }),

      addObjectToCatalog: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: CatalogObject,
        args: {
          objectId: t.arg.string({ required: true }),
          objectType: t.arg({ type: ObjectType, required: true }),
          access: t.arg({ type: ObjectAccess, required: true }),
          catalogCollectionId: t.arg.string({ required: false }),
        },
        resolve: async (_, args, ctx) => {
          // if defined, >= WRITE permissions on catalog collection required
          const validAccess =
            args.catalogCollectionId &&
            args.catalogCollectionId !== MISSING_CATALOG_COLLECTION_ID
              ? await checkAccess(
                  [
                    {
                      catalogCollectionId: args.catalogCollectionId,
                      minimumPermissionLevel: DB.PermissionLevel.WRITE,
                    },
                  ],
                  ctx
                )
              : true
          if (!validAccess) {
            return null
          }

          return await SharingService.addObjectToCatalog(
            {
              access: args.access,
              catalogCollectionId: args.catalogCollectionId,
              answerCollectionId:
                args.objectType === DB.ObjectType.ANSWER_COLLECTION
                  ? parseInt(args.objectId)
                  : undefined,
              elementId:
                args.objectType === DB.ObjectType.ELEMENT
                  ? parseInt(args.objectId)
                  : undefined,
              courseId: undefined, // not supported in catalog at the moment
              liveQuizId:
                // not supported in catalog at the moment (except templates)
                args.objectType === DB.ObjectType.LIVE_QUIZ
                  ? args.objectId
                  : undefined,
              practiceQuizId: undefined, // not supported in catalog at the moment (except templates)
              microLearningId: undefined, // not supported in catalog at the moment (except templates)
              groupActivityId: undefined, // not supported in catalog at the moment (except templates)
            },
            ctx
          )
        },
      }),

      copyCatalogObjectToAccount: t.withAuth(asUserFullAccess).boolean({
        nullable: false,
        args: {
          objectId: t.arg.string({ required: true }),
          objectType: t.arg({ type: ObjectType, required: true }),
          catalogCollectionId: t.arg.string({ required: false }),
        },
        resolve: async (_, args, ctx) => {
          // access control implemented inside service functions (does not fit default schema)
          if (args.objectType === DB.ObjectType.ANSWER_COLLECTION) {
            return await SharingService.copyAnswerCollectionToAccount(
              {
                collectionId: parseInt(args.objectId),
                catalogCollectionId: args.catalogCollectionId,
              },
              ctx
            )
          } else if (args.objectType === DB.ObjectType.ELEMENT) {
            return await SharingService.copyElementToAccount(
              {
                elementId: parseInt(args.objectId),
                catalogCollectionId: args.catalogCollectionId,
              },
              ctx
            )
          }

          // elements and activities are not supported for the import feature (for now)
          return false
        },
      }),

      importCatalogObject: t.withAuth(asUserFullAccess).boolean({
        nullable: false,
        args: {
          objectId: t.arg.string({ required: true }),
          objectType: t.arg({ type: ObjectType, required: true }),
          catalogCollectionId: t.arg.string({ required: false }),
        },
        resolve: async (_, args, ctx) => {
          // access control implemented inside service functions (does not fit default schema)
          if (args.objectType === DB.ObjectType.ANSWER_COLLECTION) {
            return await SharingService.importAnswerCollection(
              {
                collectionId: parseInt(args.objectId),
                catalogCollectionId: args.catalogCollectionId,
              },
              ctx
            )
          }

          // elements and activities are not supported for the import feature (for now)
          return false
        },
      }),

      requestCatalogObject: t.withAuth(asUserFullAccess).boolean({
        nullable: false,
        args: {
          objectId: t.arg.string({ required: true }),
          objectType: t.arg({ type: ObjectType, required: true }),
          catalogCollectionId: t.arg.string({ required: false }),
          requestedPermissionLevel: t.arg({
            type: PermissionLevel,
            required: false,
          }),
        },
        resolve: async (_, args, ctx) => {
          // access control implemented inside service function (does not fit default schema)
          return await SharingService.requestCatalogObject(
            {
              requestedPermissionLevel: args.requestedPermissionLevel,
              catalogCollectionId: args.catalogCollectionId,
              answerCollectionId:
                args.objectType === DB.ObjectType.ANSWER_COLLECTION
                  ? parseInt(args.objectId)
                  : undefined,
              elementId:
                args.objectType === DB.ObjectType.ELEMENT
                  ? parseInt(args.objectId)
                  : undefined,
              courseId: undefined,
              liveQuizId: undefined,
              practiceQuizId: undefined,
              microLearningId: undefined,
              groupActivityId: undefined,
            },
            ctx
          )
        },
      }),

      cancelObjectSharingRequest: t.withAuth(asUserFullAccess).boolean({
        nullable: false,
        args: {
          objectId: t.arg.string({ required: true }),
          objectType: t.arg({ type: ObjectType, required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await SharingService.cancelObjectSharingRequest(
            {
              answerCollectionId:
                args.objectType === DB.ObjectType.ANSWER_COLLECTION
                  ? parseInt(args.objectId)
                  : undefined,
              elementId:
                args.objectType === DB.ObjectType.ELEMENT
                  ? parseInt(args.objectId)
                  : undefined,
              courseId: undefined,
              liveQuizId: undefined,
              practiceQuizId: undefined,
              microLearningId: undefined,
              groupActivityId: undefined,
            },
            ctx
          )
        },
      }),

      deleteAnswerCollection: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: 'Int',
        args: { collectionId: t.arg.int({ required: true }) },
        resolve: withPermission(
          (args) => ({ answerCollectionId: args.collectionId }),
          DB.PermissionLevel.ADMIN,
          async (_, args, ctx) => {
            return await ResourcesService.deleteAnswerCollection(args, ctx)
          }
        ),
      }),

      createCatalogCollection: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: CatalogCollection,
        args: {
          name: t.arg.string({ required: true }),
          access: t.arg({ type: ObjectAccess, required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await SharingService.createCatalogCollection(args, ctx)
        },
      }),

      changeCatalogObjectAccess: t.withAuth(asUserFullAccess).boolean({
        nullable: false,
        args: {
          assignmentId: t.arg.int({ required: true }),
          access: t.arg({ type: ObjectAccess, required: true }),
        },
        resolve: async (_, args, ctx) => {
          // access control implemented inside service function (does not fit default schema)
          return await SharingService.changeCatalogObjectAccess(args, ctx)
        },
      }),

      changeCatalogCollectionObjectAccess: t
        .withAuth(asUserFullAccess)
        .boolean({
          nullable: true,
          args: {
            catalogCollectionId: t.arg.string({ required: true }),
            access: t.arg({ type: ObjectAccess, required: true }),
          },
          resolve: withPermission(
            (args) => ({ catalogCollectionId: args.catalogCollectionId }),
            DB.PermissionLevel.ADMIN,
            async (_, args, ctx) => {
              return await SharingService.changeCatalogCollectionObjectAccess(
                args,
                ctx
              )
            }
          ),
        }),

      changeCatalogCollectionName: t.withAuth(asUserFullAccess).boolean({
        nullable: true,
        args: {
          catalogCollectionId: t.arg.string({ required: true }),
          name: t.arg.string({ required: true }),
        },
        resolve: withPermission(
          (args) => ({ catalogCollectionId: args.catalogCollectionId }),
          DB.PermissionLevel.WRITE,
          async (_, args, ctx) => {
            return await SharingService.changeCatalogCollectionName(args, ctx)
          }
        ),
      }),

      requestCatalogCollection: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: CatalogCollection,
        args: {
          catalogCollectionId: t.arg.string({ required: true }),
          requestedPermissionLevel: t.arg({
            type: PermissionLevel,
            required: false,
          }),
        },
        resolve: async (_, args, ctx) => {
          return await SharingService.requestCatalogCollection(args, ctx)
        },
      }),

      deleteCatalogCollection: t.withAuth(asUserFullAccess).string({
        nullable: true,
        args: { catalogCollectionId: t.arg.string({ required: true }) },
        resolve: withPermission(
          (args) => ({ catalogCollectionId: args.catalogCollectionId }),
          DB.PermissionLevel.ADMIN,
          async (_, args, ctx) => {
            return await SharingService.deleteCatalogCollection(args, ctx)
          }
        ),
      }),

      createActivityTemplate: t.withAuth(asUserFullAccess).boolean({
        nullable: true,
        args: {
          activityId: t.arg.string({ required: true }),
          activityType: t.arg({ type: ActivityType, required: true }),
          templateName: t.arg.string({ required: true }),
          templateDescription: t.arg.string({ required: true }),
          templateInstructions: t.arg.string({ required: true }),
          copyBeforeConversion: t.arg.boolean({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          // >= ADMIN permissions on the activity required (conversion = live quiz not available anymore)
          const validAccess = await checkAccess(
            [
              ...(args.activityType === ActivityTypeEnum.LIVE_QUIZ
                ? [
                    {
                      liveQuizId: args.activityId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.activityType === ActivityTypeEnum.PRACTICE_QUIZ
                ? [
                    {
                      practiceQuizId: args.activityId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.activityType === ActivityTypeEnum.MICRO_LEARNING
                ? [
                    {
                      microLearningId: args.activityId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.activityType === ActivityTypeEnum.GROUP_ACTIVITY
                ? [
                    {
                      groupActivityId: args.activityId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
            ],
            ctx
          )
          if (!validAccess) {
            return null
          }

          return await TemplateService.createActivityTemplate(args, ctx)
        },
      }),

      editActivityTemplate: t.withAuth(asUserFullAccess).boolean({
        nullable: false,
        args: {
          activityId: t.arg.string({ required: true }),
          activityType: t.arg({ type: ActivityType, required: true }),
          templateId: t.arg.string({ required: true }),
          name: t.arg.string({ required: true }),
          description: t.arg.string({ required: true }),
          instructions: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          // >= WRITE permissions on the activity required
          const validAccess = await checkAccess(
            [
              ...(args.activityType === ActivityTypeEnum.LIVE_QUIZ
                ? [
                    {
                      liveQuizId: args.activityId,
                      minimumPermissionLevel: DB.PermissionLevel.WRITE,
                    },
                  ]
                : []),
              ...(args.activityType === ActivityTypeEnum.PRACTICE_QUIZ
                ? [
                    {
                      practiceQuizId: args.activityId,
                      minimumPermissionLevel: DB.PermissionLevel.WRITE,
                    },
                  ]
                : []),
              ...(args.activityType === ActivityTypeEnum.MICRO_LEARNING
                ? [
                    {
                      microLearningId: args.activityId,
                      minimumPermissionLevel: DB.PermissionLevel.WRITE,
                    },
                  ]
                : []),
              ...(args.activityType === ActivityTypeEnum.GROUP_ACTIVITY
                ? [
                    {
                      groupActivityId: args.activityId,
                      minimumPermissionLevel: DB.PermissionLevel.WRITE,
                    },
                  ]
                : []),
            ],
            ctx
          )
          if (!validAccess) {
            return false
          }

          return await TemplateService.editActivityTemplate(args, ctx)
        },
      }),

      deleteActivityTemplate: t.withAuth(asUserFullAccess).string({
        nullable: true,
        args: {
          activityId: t.arg.string({ required: true }),
          activityType: t.arg({ type: ActivityType, required: true }),
        },
        resolve: async (_, args, ctx) => {
          // >= ADMIN permissions on the activity required
          const validAccess = await checkAccess(
            [
              ...(args.activityType === ActivityTypeEnum.LIVE_QUIZ
                ? [
                    {
                      liveQuizId: args.activityId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.activityType === ActivityTypeEnum.PRACTICE_QUIZ
                ? [
                    {
                      practiceQuizId: args.activityId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.activityType === ActivityTypeEnum.MICRO_LEARNING
                ? [
                    {
                      microLearningId: args.activityId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.activityType === ActivityTypeEnum.GROUP_ACTIVITY
                ? [
                    {
                      groupActivityId: args.activityId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
            ],
            ctx
          )
          if (!validAccess) {
            return null
          }

          return await TemplateService.deleteActivityTemplate(args, ctx)
        },
      }),

      createLiveQuizFromTemplate: t.withAuth(asUserFullAccess).string({
        nullable: true,
        args: {
          templateId: t.arg.string({ required: true }),
          name: t.arg.string({ required: true }),
          displayName: t.arg.string({ required: true }),
          description: t.arg.string({ required: false }),
          courseId: t.arg.string({ required: false }),
          isGamificationEnabled: t.arg.boolean({ required: true }),
          blocks: t.arg({
            type: [TemplateBlockInput],
            required: true,
          }),
        },
        resolve: async (_, args, ctx) => {
          return await TemplateService.createLiveQuizFromTemplate(args, ctx)
        },
      }),

      shareObject: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: PermissionInfo,
        args: {
          objectId: t.arg.string({ required: true }),
          objectType: t.arg({ type: ObjectType, required: true }),
          permissionLevel: t.arg({ type: PermissionLevel, required: true }),
          shortnameOrEmail: t.arg.string({ required: false }),
          userGroupId: t.arg.int({ required: false }),
          propagation: t.arg.boolean({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          // ownership is only moved through transferObjectOwnership
          if (args.permissionLevel === DB.PermissionLevel.OWNER) {
            return null
          }

          // >= ADMIN permissions on the object required
          const validAccess = await checkAccess(
            [
              ...(args.objectType === DB.ObjectType.CATALOG_COLLECTION
                ? [
                    {
                      catalogCollectionId: args.objectId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.ANSWER_COLLECTION
                ? [
                    {
                      answerCollectionId: parseInt(args.objectId),
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.ELEMENT
                ? [
                    {
                      elementId: parseInt(args.objectId),
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.COURSE
                ? [
                    {
                      courseId: args.objectId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.LIVE_QUIZ
                ? [
                    {
                      liveQuizId: args.objectId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.PRACTICE_QUIZ
                ? [
                    {
                      practiceQuizId: args.objectId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.MICRO_LEARNING
                ? [
                    {
                      microLearningId: args.objectId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.GROUP_ACTIVITY
                ? [
                    {
                      groupActivityId: args.objectId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
            ],
            ctx
          )
          if (!validAccess) {
            return null
          }

          return await SharingService.shareObject(
            {
              permissionLevel: args.permissionLevel,
              shortnameOrEmail: args.shortnameOrEmail,
              userGroupId: args.userGroupId,
              propagation: args.propagation,
              catalogCollectionId:
                args.objectType === DB.ObjectType.CATALOG_COLLECTION
                  ? args.objectId
                  : undefined,
              answerCollectionId:
                args.objectType === DB.ObjectType.ANSWER_COLLECTION
                  ? parseInt(args.objectId)
                  : undefined,
              elementId:
                args.objectType === DB.ObjectType.ELEMENT
                  ? parseInt(args.objectId)
                  : undefined,
              courseId:
                args.objectType === DB.ObjectType.COURSE
                  ? args.objectId
                  : undefined,
              liveQuizId:
                args.objectType === DB.ObjectType.LIVE_QUIZ
                  ? args.objectId
                  : undefined,
              practiceQuizId:
                args.objectType === DB.ObjectType.PRACTICE_QUIZ
                  ? args.objectId
                  : undefined,
              microLearningId:
                args.objectType === DB.ObjectType.MICRO_LEARNING
                  ? args.objectId
                  : undefined,
              groupActivityId:
                args.objectType === DB.ObjectType.GROUP_ACTIVITY
                  ? args.objectId
                  : undefined,
            },
            ctx
          )
        },
      }),

      revokeObjectAccess: t.withAuth(asUserFullAccess).int({
        nullable: true,
        args: {
          permissionId: t.arg.int({ required: true }),
          objectId: t.arg.string({ required: true }),
          objectType: t.arg({ type: ObjectType, required: true }),
        },
        resolve: async (_, args, ctx) => {
          const validAccess = await checkAccess(
            [
              ...(args.objectType === DB.ObjectType.CATALOG_COLLECTION
                ? [
                    {
                      catalogCollectionId: args.objectId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.ANSWER_COLLECTION
                ? [
                    {
                      answerCollectionId: parseInt(args.objectId),
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.ELEMENT
                ? [
                    {
                      elementId: parseInt(args.objectId),
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.COURSE
                ? [
                    {
                      courseId: args.objectId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.LIVE_QUIZ
                ? [
                    {
                      liveQuizId: args.objectId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.PRACTICE_QUIZ
                ? [
                    {
                      practiceQuizId: args.objectId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.MICRO_LEARNING
                ? [
                    {
                      microLearningId: args.objectId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.GROUP_ACTIVITY
                ? [
                    {
                      groupActivityId: args.objectId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
            ],
            ctx
          )
          if (!validAccess) {
            return null
          }

          return await SharingService.revokeObjectAccess(
            {
              permissionId: args.permissionId,
              catalogCollectionId:
                args.objectType === DB.ObjectType.CATALOG_COLLECTION
                  ? args.objectId
                  : undefined,
              answerCollectionId:
                args.objectType === DB.ObjectType.ANSWER_COLLECTION
                  ? parseInt(args.objectId)
                  : undefined,
              elementId:
                args.objectType === DB.ObjectType.ELEMENT
                  ? parseInt(args.objectId)
                  : undefined,
              courseId:
                args.objectType === DB.ObjectType.COURSE
                  ? args.objectId
                  : undefined,
              liveQuizId:
                args.objectType === DB.ObjectType.LIVE_QUIZ
                  ? args.objectId
                  : undefined,
              practiceQuizId:
                args.objectType === DB.ObjectType.PRACTICE_QUIZ
                  ? args.objectId
                  : undefined,
              microLearningId:
                args.objectType === DB.ObjectType.MICRO_LEARNING
                  ? args.objectId
                  : undefined,
              groupActivityId:
                args.objectType === DB.ObjectType.GROUP_ACTIVITY
                  ? args.objectId
                  : undefined,
            },
            ctx
          )
        },
      }),

      changePermissionLevel: t.withAuth(asUserFullAccess).boolean({
        nullable: false,
        args: {
          permissionId: t.arg.int({ required: true }),
          permissionLevel: t.arg({ type: PermissionLevel, required: true }),
          objectId: t.arg.string({ required: true }),
          objectType: t.arg({ type: ObjectType, required: true }),
          propagation: t.arg.boolean({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          // ownership is only moved through transferObjectOwnership
          if (args.permissionLevel === DB.PermissionLevel.OWNER) {
            return false
          }

          // >= ADMIN permissions on the object required
          const validAccess = await checkAccess(
            [
              ...(args.objectType === DB.ObjectType.CATALOG_COLLECTION
                ? [
                    {
                      catalogCollectionId: args.objectId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.ANSWER_COLLECTION
                ? [
                    {
                      answerCollectionId: parseInt(args.objectId),
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.ELEMENT
                ? [
                    {
                      elementId: parseInt(args.objectId),
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.COURSE
                ? [
                    {
                      courseId: args.objectId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.LIVE_QUIZ
                ? [
                    {
                      liveQuizId: args.objectId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.PRACTICE_QUIZ
                ? [
                    {
                      practiceQuizId: args.objectId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.MICRO_LEARNING
                ? [
                    {
                      microLearningId: args.objectId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
              ...(args.objectType === DB.ObjectType.GROUP_ACTIVITY
                ? [
                    {
                      groupActivityId: args.objectId,
                      minimumPermissionLevel: DB.PermissionLevel.ADMIN,
                    },
                  ]
                : []),
            ],
            ctx
          )
          if (!validAccess) {
            return false
          }

          return await SharingService.changeObjectPermissionLevel(
            {
              permissionId: args.permissionId,
              permissionLevel: args.permissionLevel,
              propagation: args.propagation,
              catalogCollectionId:
                args.objectType === DB.ObjectType.CATALOG_COLLECTION
                  ? args.objectId
                  : undefined,
              answerCollectionId:
                args.objectType === DB.ObjectType.ANSWER_COLLECTION
                  ? parseInt(args.objectId)
                  : undefined,
              elementId:
                args.objectType === DB.ObjectType.ELEMENT
                  ? parseInt(args.objectId)
                  : undefined,
              courseId:
                args.objectType === DB.ObjectType.COURSE
                  ? args.objectId
                  : undefined,
              liveQuizId:
                args.objectType === DB.ObjectType.LIVE_QUIZ
                  ? args.objectId
                  : undefined,
              practiceQuizId:
                args.objectType === DB.ObjectType.PRACTICE_QUIZ
                  ? args.objectId
                  : undefined,
              microLearningId:
                args.objectType === DB.ObjectType.MICRO_LEARNING
                  ? args.objectId
                  : undefined,
              groupActivityId:
                args.objectType === DB.ObjectType.GROUP_ACTIVITY
                  ? args.objectId
                  : undefined,
            },
            ctx
          )
        },
      }),

      transferObjectOwnership: t.withAuth(asUserFullAccess).field({
        nullable: true,
        type: PermissionInfo,
        args: {
          objectId: t.arg.string({ required: true }),
          objectType: t.arg({ type: ObjectType, required: true }),
          shortnameOrEmail: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          if (args.objectType === DB.ObjectType.CATALOG_COLLECTION) {
            // == OWNER permissions on catalog collection required
            const validAccess = await checkAccess(
              [
                {
                  catalogCollectionId: args.objectId,
                  minimumPermissionLevel: DB.PermissionLevel.OWNER,
                },
              ],
              ctx
            )
            if (!validAccess) {
              return null
            }

            return await SharingService.transferCatalogCollectionOwnership(
              {
                id: args.objectId,
                shortnameOrEmail: args.shortnameOrEmail,
              },
              ctx
            )
          } else if (args.objectType === DB.ObjectType.ANSWER_COLLECTION) {
            // == OWNER permissions on answer collection required
            const validAccess = await checkAccess(
              [
                {
                  answerCollectionId: parseInt(args.objectId),
                  minimumPermissionLevel: DB.PermissionLevel.OWNER,
                },
              ],
              ctx
            )
            if (!validAccess) {
              return null
            }

            return await SharingService.transferAnswerCollectionOwnership(
              {
                id: parseInt(args.objectId),
                shortnameOrEmail: args.shortnameOrEmail,
              },
              ctx
            )
          } else if (args.objectType === DB.ObjectType.ELEMENT) {
            // == OWNER permissions on element required
            const validAccess = await checkAccess(
              [
                {
                  elementId: parseInt(args.objectId),
                  minimumPermissionLevel: DB.PermissionLevel.OWNER,
                },
              ],
              ctx
            )
            if (!validAccess) {
              return null
            }

            return await SharingService.transferElementOwnership(
              {
                id: parseInt(args.objectId),
                shortnameOrEmail: args.shortnameOrEmail,
              },
              ctx
            )
          } else if (args.objectType === DB.ObjectType.COURSE) {
            // == OWNER permissions on course required
            const validAccess = await checkAccess(
              [
                {
                  courseId: args.objectId,
                  minimumPermissionLevel: DB.PermissionLevel.OWNER,
                },
              ],
              ctx
            )
            if (!validAccess) {
              return null
            }

            return await SharingService.transferCourseOwnership(
              {
                id: args.objectId,
                shortnameOrEmail: args.shortnameOrEmail,
              },
              ctx
            )
          } else if (args.objectType === DB.ObjectType.LIVE_QUIZ) {
            // == OWNER permissions on live quiz required
            const validAccess = await checkAccess(
              [
                {
                  liveQuizId: args.objectId,
                  minimumPermissionLevel: DB.PermissionLevel.OWNER,
                },
              ],
              ctx
            )
            if (!validAccess) {
              return null
            }

            return await SharingService.transferLiveQuizOwnership(
              {
                id: args.objectId,
                shortnameOrEmail: args.shortnameOrEmail,
              },
              ctx
            )
          } else if (args.objectType === DB.ObjectType.PRACTICE_QUIZ) {
            // == OWNER permissions on practice quiz required
            const validAccess = await checkAccess(
              [
                {
                  practiceQuizId: args.objectId,
                  minimumPermissionLevel: DB.PermissionLevel.OWNER,
                },
              ],
              ctx
            )
            if (!validAccess) {
              return null
            }

            return await SharingService.transferPracticeQuizOwnership(
              {
                id: args.objectId,
                shortnameOrEmail: args.shortnameOrEmail,
              },
              ctx
            )
          } else if (args.objectType === DB.ObjectType.MICRO_LEARNING) {
            // == OWNER permissions on microlearning required
            const validAccess = await checkAccess(
              [
                {
                  microLearningId: args.objectId,
                  minimumPermissionLevel: DB.PermissionLevel.OWNER,
                },
              ],
              ctx
            )
            if (!validAccess) {
              return null
            }

            return await SharingService.transferMicroLearningOwnership(
              {
                id: args.objectId,
                shortnameOrEmail: args.shortnameOrEmail,
              },
              ctx
            )
          } else if (args.objectType === DB.ObjectType.GROUP_ACTIVITY) {
            // == OWNER permissions on group activity required
            const validAccess = await checkAccess(
              [
                {
                  groupActivityId: args.objectId,
                  minimumPermissionLevel: DB.PermissionLevel.OWNER,
                },
              ],
              ctx
            )
            if (!validAccess) {
              return null
            }

            return await SharingService.transferGroupActivityOwnership(
              {
                id: args.objectId,
                shortnameOrEmail: args.shortnameOrEmail,
              },
              ctx
            )
          }

          return null
        },
      }),

      removeObject: t.withAuth(asUserFullAccess).string({
        nullable: true,
        args: {
          objectId: t.arg.string({ required: true }),
          objectType: t.arg({ type: ObjectType, required: true }),
        },
        resolve: async (_, args, ctx) => {
          if (args.objectType === DB.ObjectType.ANSWER_COLLECTION) {
            return await ResourcesService.removeAnswerCollection(
              { id: parseInt(args.objectId) },
              ctx
            )
          } else if (args.objectType === DB.ObjectType.ELEMENT) {
            return await ElementService.removeElement(
              { id: parseInt(args.objectId) },
              ctx
            )
          } else if (args.objectType === DB.ObjectType.COURSE) {
            return await CourseService.removeCourse({ id: args.objectId }, ctx)
          } else if (args.objectType === DB.ObjectType.LIVE_QUIZ) {
            return await LiveQuizService.removeLiveQuiz(
              { id: args.objectId },
              ctx
            )
          } else if (args.objectType === DB.ObjectType.PRACTICE_QUIZ) {
            return await PracticeQuizService.removePracticeQuiz(
              { id: args.objectId },
              ctx
            )
          } else if (args.objectType === DB.ObjectType.MICRO_LEARNING) {
            return await MicroLearningService.removeMicroLearning(
              { id: args.objectId },
              ctx
            )
          } else if (args.objectType === DB.ObjectType.GROUP_ACTIVITY) {
            return await GroupService.removeGroupActivity(
              { id: args.objectId },
              ctx
            )
          }

          return null
        },
      }),

      removeCatalogObjectAssignment: t.withAuth(asUserFullAccess).boolean({
        nullable: false,
        args: { assignmentId: t.arg.int({ required: true }) },
        resolve: async (_, args, ctx) => {
          return await SharingService.removeCatalogObjectAssignment(args, ctx)
        },
      }),

      approveObjectSharingRequest: t.withAuth(asUserFullAccess).boolean({
        nullable: false,
        args: {
          requestId: t.arg.int({ required: true }),
          userId: t.arg.string({ required: true }),
          permissionLevel: t.arg({ type: PermissionLevel, required: true }),
          propagation: t.arg.boolean({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          // ownership is only moved through transferObjectOwnership
          if (args.permissionLevel === DB.PermissionLevel.OWNER) {
            return false
          }

          return await SharingService.resolveObjectSharingRequest(
            { ...args, approved: true },
            ctx
          )
        },
      }),

      declineObjectSharingRequest: t.withAuth(asUserFullAccess).boolean({
        nullable: false,
        args: {
          requestId: t.arg.int({ required: true }),
          userId: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await SharingService.resolveObjectSharingRequest(
            {
              ...args,
              permissionLevel: DB.PermissionLevel.READ, // dummy value for interface typing
              propagation: false,
              approved: false,
            },
            ctx
          )
        },
      }),
      // #endregion

      // ----- USER WITH STANDARD ACTIVITY ACCESS -----
      // #region
      createPracticeQuiz: t
        .withAuth(asUserFullAccessForStandardActivities)
        .field({
          nullable: true,
          type: ActivityInfo,
          args: {
            name: t.arg.string({ required: true }),
            displayName: t.arg.string({ required: true }),
            description: t.arg.string({ required: false }),
            stacks: t.arg({
              type: [ElementStackInput],
              required: true,
            }),
            courseId: t.arg.string({ required: true }),
            multiplier: t.arg.int({ required: true }),
            order: t.arg({
              type: ElementOrderType,
              required: true,
            }),
            resetTimeDays: t.arg.int({ required: true }),
            isEscapeRoom: t.arg.boolean({ required: false }),
            escapeRoomTimeLimit: t.arg.int({ required: false }),
            escapeRoomHintPenalty: t.arg.int({ required: false }),
            escapeRoomIntroText: t.arg.string({ required: false }),
            escapeRoomRules: t.arg({
              type: EscapeRoomRulesInputRef,
              required: false,
            }),
          },
          resolve: async (_, args, ctx) => {
            return await PracticeQuizService.manipulatePracticeQuiz(args, ctx)
          },
        }),

      editPracticeQuiz: t
        .withAuth(asUserFullAccessForStandardActivities)
        .field({
          nullable: true,
          type: ActivityInfo,
          args: {
            id: t.arg.string({ required: true }),
            name: t.arg.string({ required: true }),
            displayName: t.arg.string({ required: true }),
            description: t.arg.string({ required: false }),
            stacks: t.arg({
              type: [ElementStackInput],
              required: true,
            }),
            courseId: t.arg.string({ required: true }),
            multiplier: t.arg.int({ required: true }),
            order: t.arg({
              type: ElementOrderType,
              required: true,
            }),
            resetTimeDays: t.arg.int({ required: true }),
            isEscapeRoom: t.arg.boolean({ required: false }),
            escapeRoomTimeLimit: t.arg.int({ required: false }),
            escapeRoomHintPenalty: t.arg.int({ required: false }),
            escapeRoomIntroText: t.arg.string({ required: false }),
            escapeRoomRules: t.arg({
              type: EscapeRoomRulesInputRef,
              required: false,
            }),
          },
          resolve: withPermission(
            (args) => ({ practiceQuizId: args.id }),
            DB.PermissionLevel.WRITE,
            async (_, args, ctx) => {
              return await PracticeQuizService.manipulatePracticeQuiz(args, ctx)
            }
          ),
        }),

      createMicroLearning: t
        .withAuth(asUserFullAccessForStandardActivities)
        .field({
          nullable: true,
          type: ActivityInfo,
          args: {
            name: t.arg.string({ required: true }),
            displayName: t.arg.string({ required: true }),
            description: t.arg.string({ required: false }),
            stacks: t.arg({ required: true, type: [ElementStackInput] }),
            courseId: t.arg.string({ required: true }),
            multiplier: t.arg.int({ required: true }),
            startDate: t.arg({ type: 'Date', required: true }),
            endDate: t.arg({ type: 'Date', required: true }),
            isEscapeRoom: t.arg.boolean({ required: false }),
            escapeRoomTimeLimit: t.arg.int({ required: false }),
            escapeRoomHintPenalty: t.arg.int({ required: false }),
            escapeRoomIntroText: t.arg.string({ required: false }),
            escapeRoomRules: t.arg({
              type: EscapeRoomRulesInputRef,
              required: false,
            }),
          },
          resolve: async (_, args, ctx) => {
            return await MicroLearningService.manipulateMicroLearning(args, ctx)
          },
        }),

      editMicroLearning: t
        .withAuth(asUserFullAccessForStandardActivities)
        .field({
          nullable: true,
          type: ActivityInfo,
          args: {
            id: t.arg.string({ required: true }),
            name: t.arg.string({ required: true }),
            displayName: t.arg.string({ required: true }),
            description: t.arg.string({ required: false }),
            stacks: t.arg({ required: true, type: [ElementStackInput] }),
            courseId: t.arg.string({ required: true }),
            multiplier: t.arg.int({ required: true }),
            startDate: t.arg({ type: 'Date', required: true }),
            endDate: t.arg({ type: 'Date', required: true }),
            isEscapeRoom: t.arg.boolean({ required: false }),
            escapeRoomTimeLimit: t.arg.int({ required: false }),
            escapeRoomHintPenalty: t.arg.int({ required: false }),
            escapeRoomIntroText: t.arg.string({ required: false }),
            escapeRoomRules: t.arg({
              type: EscapeRoomRulesInputRef,
              required: false,
            }),
          },
          resolve: withPermission(
            (args) => ({ microLearningId: args.id }),
            DB.PermissionLevel.WRITE,
            async (_, args, ctx) => {
              return await MicroLearningService.manipulateMicroLearning(
                args,
                ctx
              )
            }
          ),
        }),

      extendMicroLearning: t
        .withAuth(asUserFullAccessForStandardActivities)
        .field({
          nullable: true,
          type: MicroLearning,
          args: {
            id: t.arg.string({ required: true }),
            endDate: t.arg({ type: 'Date', required: true }),
          },
          resolve: withPermission(
            (args) => ({ microLearningId: args.id }),
            DB.PermissionLevel.EXECUTE,
            async (_, args, ctx) => {
              return await MicroLearningService.extendMicroLearning(args, ctx)
            }
          ),
        }),

      endMicroLearning: t
        .withAuth(asUserFullAccessForStandardActivities)
        .field({
          nullable: true,
          type: MicroLearning,
          args: { id: t.arg.string({ required: true }) },
          resolve: withPermission(
            (args) => ({ microLearningId: args.id }),
            DB.PermissionLevel.EXECUTE,
            async (_, args, ctx) => {
              return await MicroLearningService.endMicroLearning(args, ctx)
            }
          ),
        }),

      createGroupActivity: t
        .withAuth(asUserFullAccessForStandardActivities)
        .field({
          nullable: true,
          type: ActivityInfo,
          args: {
            name: t.arg.string({ required: true }),
            displayName: t.arg.string({ required: true }),
            description: t.arg.string({ required: false }),
            courseId: t.arg.string({ required: true }),
            multiplier: t.arg.int({ required: true }),
            startDate: t.arg({ type: 'Date', required: true }),
            endDate: t.arg({ type: 'Date', required: true }),
            clues: t.arg({ required: true, type: [GroupActivityClueInput] }),
            stack: t.arg({ required: true, type: ElementStackInput }),
            isEscapeRoom: t.arg.boolean({ required: false }),
            escapeRoomTimeLimit: t.arg.int({ required: false }),
            escapeRoomHintPenalty: t.arg.int({ required: false }),
            escapeRoomIntroText: t.arg.string({ required: false }),
            escapeRoomRules: t.arg({
              type: EscapeRoomRulesInputRef,
              required: false,
            }),
            escapeRoomSessionClock: t.arg.boolean({ required: false }),
            escapeTeamSource: t.arg({
              type: EscapeTeamSource,
              required: false,
            }),
            escapeJoinPin: t.arg.string({ required: false }),
          },
          resolve: async (_, args, ctx) => {
            return await GroupService.manipulateGroupActivity(args, ctx)
          },
        }),

      editGroupActivity: t
        .withAuth(asUserFullAccessForStandardActivities)
        .field({
          nullable: true,
          type: ActivityInfo,
          args: {
            id: t.arg.string({ required: true }),
            name: t.arg.string({ required: true }),
            displayName: t.arg.string({ required: true }),
            description: t.arg.string({ required: false }),
            courseId: t.arg.string({ required: true }),
            multiplier: t.arg.int({ required: true }),
            startDate: t.arg({ type: 'Date', required: true }),
            endDate: t.arg({ type: 'Date', required: true }),
            clues: t.arg({ required: true, type: [GroupActivityClueInput] }),
            stack: t.arg({ required: true, type: ElementStackInput }),
            isEscapeRoom: t.arg.boolean({ required: false }),
            escapeRoomTimeLimit: t.arg.int({ required: false }),
            escapeRoomHintPenalty: t.arg.int({ required: false }),
            escapeRoomIntroText: t.arg.string({ required: false }),
            escapeRoomRules: t.arg({
              type: EscapeRoomRulesInputRef,
              required: false,
            }),
            escapeRoomSessionClock: t.arg.boolean({ required: false }),
            escapeTeamSource: t.arg({
              type: EscapeTeamSource,
              required: false,
            }),
            escapeJoinPin: t.arg.string({ required: false }),
          },
          resolve: withPermission(
            (args) => ({ groupActivityId: args.id }),
            DB.PermissionLevel.WRITE,
            async (_, args, ctx) => {
              return await GroupService.manipulateGroupActivity(args, ctx)
            }
          ),
        }),

      extendGroupActivity: t
        .withAuth(asUserFullAccessForStandardActivities)
        .field({
          nullable: true,
          type: GroupActivity,
          args: {
            id: t.arg.string({ required: true }),
            endDate: t.arg({ type: 'Date', required: true }),
          },
          resolve: withPermission(
            (args) => ({ groupActivityId: args.id }),
            DB.PermissionLevel.EXECUTE,
            async (_, args, ctx) => {
              return await GroupService.extendGroupActivity(args, ctx)
            }
          ),
        }),

      publishPracticeQuiz: t
        .withAuth(asUserFullAccessForStandardActivities)
        .field({
          nullable: true,
          type: PracticeQuiz,
          args: {
            id: t.arg.string({ required: true }),
            availableFrom: t.arg({ type: 'Date', required: false }),
          },
          resolve: withPermission(
            (args) => ({ practiceQuizId: args.id }),
            DB.PermissionLevel.EXECUTE,
            async (_, args, ctx) => {
              return await PracticeQuizService.publishPracticeQuiz(args, ctx)
            }
          ),
        }),

      publishMicroLearning: t
        .withAuth(asUserFullAccessForStandardActivities)
        .field({
          nullable: true,
          type: MicroLearning,
          args: { id: t.arg.string({ required: true }) },
          resolve: withPermission(
            (args) => ({ microLearningId: args.id }),
            DB.PermissionLevel.EXECUTE,
            async (_, args, ctx) => {
              return await MicroLearningService.publishMicroLearning(args, ctx)
            }
          ),
        }),

      unpublishPracticeQuiz: t
        .withAuth(asUserFullAccessForStandardActivities)
        .field({
          nullable: true,
          type: PracticeQuiz,
          args: { id: t.arg.string({ required: true }) },
          resolve: withPermission(
            (args) => ({ practiceQuizId: args.id }),
            DB.PermissionLevel.EXECUTE,
            async (_, args, ctx) => {
              return await PracticeQuizService.unpublishPracticeQuiz(args, ctx)
            }
          ),
        }),

      unpublishMicroLearning: t
        .withAuth(asUserFullAccessForStandardActivities)
        .field({
          nullable: true,
          type: MicroLearning,
          args: { id: t.arg.string({ required: true }) },
          resolve: withPermission(
            (args) => ({ microLearningId: args.id }),
            DB.PermissionLevel.EXECUTE,
            async (_, args, ctx) => {
              return await MicroLearningService.unpublishMicroLearning(
                args,
                ctx
              )
            }
          ),
        }),

      deletePracticeQuiz: t
        .withAuth(asUserFullAccessForStandardActivities)
        .field({
          nullable: true,
          type: PracticeQuiz,
          args: {
            id: t.arg.string({ required: true }),
            onlyIfUnpublished: t.arg.boolean({ required: false }),
          },
          resolve: withPermission(
            (args) => ({ practiceQuizId: args.id }),
            DB.PermissionLevel.ADMIN,
            async (_, args, ctx) => {
              return await PracticeQuizService.deletePracticeQuiz(
                {
                  ...args,
                  onlyIfUnpublished: args.onlyIfUnpublished ?? undefined,
                },
                ctx
              )
            }
          ),
        }),

      // Anonymous activity teams. Joining is open to everybody with the
      // activity link; the service enforces the PIN, the caps and the limits.
      createActivityTeam: t.boolean({
        args: {
          groupActivityId: t.arg.string({ required: true }),
          name: t.arg.string({ required: true }),
          pin: t.arg.string({ required: false }),
        },
        resolve: async (_, args, ctx) =>
          ActivityTeamService.createActivityTeam(args, ctx),
      }),

      joinActivityTeam: t.boolean({
        args: {
          groupActivityId: t.arg.string({ required: true }),
          code: t.arg.string({ required: true }),
          pin: t.arg.string({ required: false }),
        },
        resolve: async (_, args, ctx) =>
          ActivityTeamService.joinActivityTeam(args, ctx),
      }),

      leaveActivityTeam: t.withAuth(asActivityTeamMember).boolean({
        args: { groupActivityId: t.arg.string({ required: true }) },
        resolve: async (_, _args, ctx) =>
          ActivityTeamService.leaveActivityTeam(ctx),
      }),

      startActivityTeamAttempt: t.withAuth(asActivityTeamMember).field({
        type: EscapeRoomAttempt,
        args: { groupActivityId: t.arg.string({ required: true }) },
        resolve: async (_, _args, ctx) =>
          EscapeRoomService.startActivityTeamAttempt(
            ctx.activityTeamMember,
            ctx
          ),
      }),

      submitActivityTeamResponse: t.withAuth(asActivityTeamMember).boolean({
        args: {
          groupActivityId: t.arg.string({ required: true }),
          responses: t.arg({ type: [StackResponseInput], required: true }),
        },
        resolve: async (_, args, ctx) =>
          ActivityTeamService.submitActivityTeamResponse(args, ctx),
      }),

      requestActivityTeamHint: t.withAuth(asActivityTeamMember).field({
        type: EscapeRoomHintResult,
        args: {
          groupActivityId: t.arg.string({ required: true }),
          instanceId: t.arg.int({ required: true }),
          hintIndex: t.arg.int({ required: false }),
        },
        resolve: async (_, args, ctx) =>
          EscapeRoomService.requestActivityTeamHint(
            args,
            ctx.activityTeamMember,
            ctx
          ),
      }),

      skipActivityTeamStage: t.withAuth(asActivityTeamMember).field({
        type: EscapeRoomAttempt,
        args: {
          groupActivityId: t.arg.string({ required: true }),
          stageId: t.arg.int({ required: false }),
        },
        resolve: async (_, args, ctx) =>
          EscapeRoomService.skipActivityTeamStage(
            args.stageId,
            ctx.activityTeamMember,
            ctx
          ),
      }),

      renameActivityTeam: t
        .withAuth(asUserFullAccessForStandardActivities)
        .boolean({
          nullable: true,
          args: {
            groupActivityId: t.arg.string({ required: true }),
            teamId: t.arg.string({ required: true }),
            name: t.arg.string({ required: true }),
          },
          resolve: withPermission(
            (args) => ({ groupActivityId: args.groupActivityId }),
            DB.PermissionLevel.WRITE,
            async (_, args, ctx) =>
              ActivityTeamService.renameActivityTeam(args, ctx)
          ),
        }),

      removeActivityTeam: t
        .withAuth(asUserFullAccessForStandardActivities)
        .boolean({
          nullable: true,
          args: {
            groupActivityId: t.arg.string({ required: true }),
            teamId: t.arg.string({ required: true }),
          },
          resolve: withPermission(
            (args) => ({ groupActivityId: args.groupActivityId }),
            DB.PermissionLevel.WRITE,
            async (_, args, ctx) =>
              ActivityTeamService.removeActivityTeam(args, ctx)
          ),
        }),

      startEscapeRoomAttempt: t.withAuth({ authenticated: true }).field({
        nullable: true,
        type: EscapeRoomAttempt,
        args: {
          practiceQuizId: t.arg.string({ required: false }),
          microLearningId: t.arg.string({ required: false }),
          groupActivityId: t.arg.string({ required: false }),
          groupId: t.arg.string({ required: false }),
          elementBlockId: t.arg.int({ required: false }),
        },
        resolve: async (_, args, ctx) => {
          return await EscapeRoomService.startEscapeRoomAttempt(args, ctx)
        },
      }),

      // Lecturer control of the session clock of a Group Activity escape room.
      setEscapeRoomSessionPhase: t
        .withAuth(asUserFullAccessForStandardActivities)
        .field({
          nullable: true,
          type: EscapeRoomConfigRef,
          args: {
            groupActivityId: t.arg.string({ required: true }),
            phase: t.arg({ type: EscapeRoomSessionPhase, required: true }),
          },
          resolve: withPermission(
            (args) => ({ groupActivityId: args.groupActivityId }),
            DB.PermissionLevel.WRITE,
            async (_, args, ctx) => {
              return await EscapeRoomService.setEscapeRoomSessionPhase(
                args,
                ctx
              )
            }
          ),
        }),

      resetEscapeRoomAttempt: t.withAuth(asUserFullAccess).boolean({
        args: {
          practiceQuizId: t.arg.string({ required: false }),
          microLearningId: t.arg.string({ required: false }),
          groupActivityId: t.arg.string({ required: false }),
          elementBlockId: t.arg.int({ required: false }),
          participantId: t.arg.string({ required: false }),
          groupId: t.arg.string({ required: false }),
        },
        resolve: async (_, args, ctx) => {
          return await EscapeRoomService.resetEscapeRoomAttempt(args, ctx)
        },
      }),

      requestEscapeRoomHint: t.withAuth({ authenticated: true }).field({
        nullable: true,
        type: EscapeRoomHintResult,
        args: {
          practiceQuizId: t.arg.string({ required: false }),
          microLearningId: t.arg.string({ required: false }),
          groupActivityId: t.arg.string({ required: false }),
          groupId: t.arg.string({ required: false }),
          elementBlockId: t.arg.int({ required: false }),
          instanceId: t.arg.int({ required: true }),
          // position of the hint the participant asks for
          hintIndex: t.arg.int({ required: false }),
        },
        resolve: async (_, args, ctx) => {
          return await EscapeRoomService.requestEscapeRoomHint(args, ctx)
        },
      }),

      skipEscapeRoomStage: t.withAuth({ authenticated: true }).field({
        nullable: true,
        type: EscapeRoomAttempt,
        args: {
          practiceQuizId: t.arg.string({ required: false }),
          microLearningId: t.arg.string({ required: false }),
          groupActivityId: t.arg.string({ required: false }),
          groupId: t.arg.string({ required: false }),
          elementBlockId: t.arg.int({ required: false }),
          // stack id for individual activities, element instance id otherwise
          stageId: t.arg.int({ required: false }),
        },
        resolve: async (_, args, ctx) => {
          return await EscapeRoomService.skipEscapeRoomStage(args, ctx)
        },
      }),

      deleteMicroLearning: t
        .withAuth(asUserFullAccessForStandardActivities)
        .field({
          nullable: true,
          type: MicroLearning,
          args: {
            id: t.arg.string({ required: true }),
            onlyIfUnpublished: t.arg.boolean({ required: false }),
          },
          resolve: withPermission(
            (args) => ({ microLearningId: args.id }),
            DB.PermissionLevel.ADMIN,
            async (_, args, ctx) => {
              return await MicroLearningService.deleteMicroLearning(
                {
                  ...args,
                  onlyIfUnpublished: args.onlyIfUnpublished ?? undefined,
                },
                ctx
              )
            }
          ),
        }),

      publishGroupActivity: t
        .withAuth(asUserFullAccessForStandardActivities)
        .field({
          nullable: true,
          type: GroupActivity,
          args: { id: t.arg.string({ required: true }) },
          resolve: withPermission(
            (args) => ({ groupActivityId: args.id }),
            DB.PermissionLevel.EXECUTE,
            async (_, args, ctx) => {
              return await GroupService.publishGroupActivity(args, ctx)
            }
          ),
        }),

      unpublishGroupActivity: t
        .withAuth(asUserFullAccessForStandardActivities)
        .field({
          nullable: true,
          type: GroupActivity,
          args: { id: t.arg.string({ required: true }) },
          resolve: withPermission(
            (args) => ({ groupActivityId: args.id }),
            DB.PermissionLevel.EXECUTE,
            async (_, args, ctx) => {
              return await GroupService.unpublishGroupActivity(args, ctx)
            }
          ),
        }),

      openGroupActivity: t
        .withAuth(asUserFullAccessForStandardActivities)
        .field({
          nullable: true,
          type: GroupActivity,
          args: { id: t.arg.string({ required: true }) },
          resolve: withPermission(
            (args) => ({ groupActivityId: args.id }),
            DB.PermissionLevel.EXECUTE,
            async (_, args, ctx) => {
              return await GroupService.openGroupActivity(args, ctx)
            }
          ),
        }),

      endGroupActivity: t
        .withAuth(asUserFullAccessForStandardActivities)
        .field({
          nullable: true,
          type: GroupActivity,
          args: { id: t.arg.string({ required: true }) },
          resolve: withPermission(
            (args) => ({ groupActivityId: args.id }),
            DB.PermissionLevel.EXECUTE,
            async (_, args, ctx) => {
              return await GroupService.endGroupActivity(args, ctx)
            }
          ),
        }),

      deleteGroupActivity: t
        .withAuth(asUserFullAccessForStandardActivities)
        .field({
          nullable: true,
          type: GroupActivity,
          args: {
            id: t.arg.string({ required: true }),
            onlyIfUnpublished: t.arg.boolean({ required: false }),
          },
          resolve: withPermission(
            (args) => ({ groupActivityId: args.id }),
            DB.PermissionLevel.ADMIN,
            async (_, args, ctx) => {
              return await GroupService.deleteGroupActivity(
                {
                  ...args,
                  onlyIfUnpublished: args.onlyIfUnpublished ?? undefined,
                },
                ctx
              )
            }
          ),
        }),

      gradeGroupActivitySubmission: t
        .withAuth(asUserFullAccessForStandardActivities)
        .field({
          nullable: true,
          type: GroupActivityInstance,
          args: {
            id: t.arg.int({ required: true }),
            groupActivityId: t.arg.string({ required: true }),
            gradingDecisions: t.arg({
              type: GroupActivityGradingInput,
              required: true,
            }),
          },
          resolve: withPermission(
            (args) => ({ groupActivityId: args.groupActivityId }),
            DB.PermissionLevel.EXECUTE,
            async (_, args, ctx) => {
              return await GroupService.gradeGroupActivitySubmission(args, ctx)
            }
          ),
        }),

      finalizeGroupActivityGrading: t
        .withAuth(asUserFullAccessForStandardActivities)
        .field({
          nullable: true,
          type: GroupActivity,
          args: { id: t.arg.string({ required: true }) },
          resolve: withPermission(
            (args) => ({ groupActivityId: args.id }),
            DB.PermissionLevel.WRITE,
            async (_, args, ctx) => {
              return await GroupService.finalizeGroupActivityGrading(args, ctx)
            }
          ),
        }),
      // #endregion

      // ----- USER OWNER OPERATIONS -----
      // #region
      createUserLogin: t.withAuth(asUserOwner).field({
        nullable: true,
        type: UserLogin,
        args: {
          password: t.arg.string({ required: true }),
          name: t.arg.string({ required: true }),
          scope: t.arg({ type: UserLoginScope, required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await AccountService.createUserLogin(args, ctx)
        },
      }),

      updateUserLogin: t.withAuth(asUserOwner).field({
        nullable: true,
        type: UserLogin,
        args: {
          id: t.arg.string({ required: true }),
          password: t.arg.string({ required: true }),
        },
        resolve: async (_, args, ctx) => {
          return await AccountService.updateUserLogin(args, ctx)
        },
      }),

      deleteUserLogin: t.withAuth(asUserOwner).field({
        nullable: true,
        type: UserLogin,
        args: { id: t.arg.string({ required: true }) },
        resolve: async (_, args, ctx) => {
          return await AccountService.deleteUserLogin(args, ctx)
        },
      }),

      requestCatalystAccess: t.withAuth(asUserOwner).field({
        type: 'Boolean',
        args: {
          institution: t.arg.string({
            required: true,
            validate: { minLength: 2, maxLength: 160 },
          }),
          useCase: t.arg.string({
            required: true,
            validate: { minLength: 20, maxLength: 2000 },
          }),
        },
        resolve: async (_, args, ctx) => {
          return await SupportService.requestCatalystAccess(args, ctx)
        },
      }),

      // #endregion
    }
  },
})
