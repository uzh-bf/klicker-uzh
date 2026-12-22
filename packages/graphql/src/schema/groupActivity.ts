import * as DB from '@klicker-uzh/prisma/client'
import {
  type GroupActivityClueInput as GroupActivityClueInputType,
  type GroupActivityDecision as GroupActivityDecisionType,
  type GroupActivityGradingDecisionInput as GroupActivityGradingDecisionInputType,
  type GroupActivityGradingInput as GroupActivityGradingInputType,
  type GroupActivityGrading as GroupActivityGradingType,
  type GroupActivityResults as GroupActivityResultsType,
  ResponseCorrectness,
} from '@klicker-uzh/types'
import builder from '../builder.js'
import type { ContextWithUser } from '../lib/context.js'
import { decryptJoinPin } from '../services/activityTeams.js'
import { checkAccess } from '../services/sharing.js'
import { type ICourse, CourseRef } from './course.js'
import {
  ChoicesResponseObject,
  SingleQuestionResponseCaseStudyCase,
} from './element.js'
import { ElementType } from './elementData.js'
import { EscapeRoomConfigRef, EscapeTeamSource } from './escapeRoomConfig.js'
import {
  type IParticipant,
  type IParticipantGroup,
  ParticipantGroupRef,
  ParticipantRef,
} from './participant.js'
import {
  type IElementStack,
  ElementStackRef,
  EscapeRoomAttemptRef,
  PublicationStatus,
} from './practiceQuiz.js'

export const ParameterType = builder.enumType('ParameterType', {
  values: Object.values(DB.ParameterType),
})

export const ResponseCorrectnessType = builder.enumType(
  'ResponseCorrectnessType',
  {
    values: Object.values(ResponseCorrectness),
  }
)

export interface IGroupActivity extends DB.GroupActivity {
  stacks?: IElementStack[]
  numOfQuestions?: number
  activityInstances?: IGroupActivityInstance[]
  course?: ICourse
  clues?: DB.GroupActivityClue[]
  escapeRoomConfig?: DB.EscapeRoomConfig | null
  canResetEscapeRoom?: boolean
}
export const GroupActivityRef =
  builder.objectRef<IGroupActivity>('GroupActivity')
export const GroupActivity = GroupActivityRef.implement({
  fields: (t) => ({
    id: t.exposeID('id'),

    name: t.exposeString('name'),
    displayName: t.exposeString('displayName'),
    description: t.exposeString('description', { nullable: true }),
    templateName: t.exposeString('templateName', { nullable: true }),

    status: t.expose('status', { type: PublicationStatus }),
    numOfQuestions: t.exposeInt('numOfQuestions', { nullable: true }),

    pointsMultiplier: t.exposeInt('pointsMultiplier', { nullable: true }),

    escapeRoomConfig: t.expose('escapeRoomConfig', {
      type: EscapeRoomConfigRef,
      nullable: true,
    }),
    canResetEscapeRoom: t.exposeBoolean('canResetEscapeRoom', {
      nullable: true,
    }),
    escapeTeamSource: t.expose('escapeTeamSource', {
      type: EscapeTeamSource,
      nullable: true,
    }),
    // Only lecturers who can edit the activity read the PIN here; everybody
    // else gets null.
    escapeJoinPin: t.string({
      nullable: true,
      resolve: async (activity, _args, ctx) => {
        if (
          !activity.escapeJoinPin ||
          (ctx.user?.role !== DB.UserRole.USER &&
            ctx.user?.role !== DB.UserRole.ADMIN)
        ) {
          return null
        }
        const hasAccess = await checkAccess(
          [
            {
              groupActivityId: activity.id,
              minimumPermissionLevel: DB.PermissionLevel.WRITE,
            },
          ],
          ctx as ContextWithUser
        )
        return hasAccess ? decryptJoinPin(activity.escapeJoinPin) : null
      },
    }),
    scheduledStartAt: t.expose('scheduledStartAt', { type: 'Date' }),
    scheduledEndAt: t.expose('scheduledEndAt', { type: 'Date' }),

    stacks: t.expose('stacks', {
      type: [ElementStackRef],
      nullable: true,
    }),

    activityInstances: t.expose('activityInstances', {
      type: [GroupActivityInstanceRef],
      nullable: true,
    }),

    course: t.expose('course', {
      type: CourseRef,
      nullable: true,
    }),

    clues: t.expose('clues', {
      type: [GroupActivityClueRef],
      nullable: true,
    }),
  }),
})

export const GroupActivityDecisionRef =
  builder.objectRef<GroupActivityDecisionType>('GroupActivityDecision')
export const GroupActivityDecision = GroupActivityDecisionRef.implement({
  fields: (t) => ({
    instanceId: t.exposeInt('instanceId'),
    type: t.expose('type', { type: ElementType }),
    freeTextResponse: t.exposeString('freeTextResponse', { nullable: true }),
    choicesResponse: t.expose('choicesResponse', {
      type: [ChoicesResponseObject],
      nullable: true,
    }),
    numericalResponse: t.exposeFloat('numericalResponse', { nullable: true }),
    contentResponse: t.exposeBoolean('contentResponse', { nullable: true }),
    selectionResponse: t.exposeIntList('selectionResponse', { nullable: true }),
    caseStudyResponse: t.expose('caseStudyResponse', {
      type: [SingleQuestionResponseCaseStudyCase],
      nullable: true,
    }),
  }),
})

export const GroupActivityGradingRef =
  builder.objectRef<GroupActivityGradingType>('GroupActivityGrading')
export const GroupActivityGrading = GroupActivityGradingRef.implement({
  fields: (t) => ({
    instanceId: t.exposeInt('instanceId'),
    score: t.exposeFloat('score'),
    maxPoints: t.exposeFloat('maxPoints'),
    feedback: t.exposeString('feedback', { nullable: true }),
  }),
})

export const GroupActivityResultsRef =
  builder.objectRef<GroupActivityResultsType>('GroupActivityResults')
export const GroupActivityResults = GroupActivityResultsRef.implement({
  fields: (t) => ({
    passed: t.exposeBoolean('passed'),
    points: t.exposeFloat('points'),
    comment: t.exposeString('comment', { nullable: true }),
    grading: t.expose('grading', {
      type: [GroupActivityGradingRef],
    }),
  }),
})

export interface IGroupActivityInstance extends DB.GroupActivityInstance {
  clues?: IGroupActivityClueInstance[]
  groupName?: string
}
export const GroupActivityInstanceRef =
  builder.objectRef<IGroupActivityInstance>('GroupActivityInstance')
export const GroupActivityInstance = GroupActivityInstanceRef.implement({
  fields: (t) => ({
    id: t.exposeInt('id'),
    decisions: t.expose('decisions', {
      type: [GroupActivityDecision],
      nullable: true,
    }),
    decisionsSubmittedAt: t.expose('decisionsSubmittedAt', {
      type: 'Date',
      nullable: true,
    }),
    results: t.expose('results', {
      type: GroupActivityResults,
      nullable: true,
    }),
    resultsComputedAt: t.expose('resultsComputedAt', {
      type: 'Date',
      nullable: true,
    }),
    clues: t.expose('clues', {
      type: [GroupActivityClueInstanceRef],
      nullable: true,
    }),
    groupActivityId: t.exposeID('groupActivityId'),
    groupName: t.exposeString('groupName', { nullable: true }),
  }),
})

export const GroupActivityClueRef =
  builder.objectRef<DB.GroupActivityClue>('GroupActivityClue')
export const GroupActivityClue = GroupActivityClueRef.implement({
  fields: (t) => ({
    id: t.exposeInt('id'),
    name: t.exposeString('name'),
    displayName: t.exposeString('displayName'),
    type: t.expose('type', { type: ParameterType }),
    value: t.exposeString('value'),
    unit: t.exposeString('unit', { nullable: true }),
  }),
})

export interface IGroupActivityClueInstance
  extends DB.GroupActivityClueInstance {
  participant: IParticipant
}
export const GroupActivityClueInstanceRef =
  builder.objectRef<IGroupActivityClueInstance>('GroupActivityClueInstance')
export const GroupActivityClueInstance = GroupActivityClueInstanceRef.implement(
  {
    fields: (t) => ({
      id: t.exposeInt('id'),

      name: t.exposeString('name'),
      displayName: t.exposeString('displayName'),
      type: t.expose('type', { type: ParameterType }),
      unit: t.exposeString('unit', { nullable: true }),
      value: t.exposeString('value', { nullable: true }),

      participant: t.expose('participant', {
        type: ParticipantRef,
      }),
    }),
  }
)

export const GroupActivityClueAssignmentRef =
  builder.objectRef<DB.GroupActivityClueAssignment>(
    'GroupActivityClueAssignment'
  )
export const GroupActivityClueAssignment =
  GroupActivityClueAssignmentRef.implement({
    fields: (t) => ({
      id: t.exposeInt('id'),
    }),
  })

export const GroupActivityParameterRef =
  builder.objectRef<DB.GroupActivityParameter>('GroupActivityParameter')
export const GroupActivityParameter = GroupActivityParameterRef.implement({
  fields: (t) => ({
    id: t.exposeInt('id'),
  }),
})

export interface IGroupActivityDetails {
  id: string
  name: string
  displayName: string
  status: DB.PublicationStatus
  description?: string | null
  scheduledStartAt?: Date
  scheduledEndAt?: Date
  group: IParticipantGroup
  course: ICourse
  activityInstance?: DB.GroupActivityInstance | null
  clues: DB.GroupActivityClue[]
  stacks: IElementStack[]
  escapeRoomConfig?: DB.EscapeRoomConfig | null
  escapeRoomStageCount?: number | null
}
export const GroupActivityDetailsRef = builder.objectRef<IGroupActivityDetails>(
  'GroupActivityDetails'
)
export const GroupActivityDetails = GroupActivityDetailsRef.implement({
  fields: (t) => ({
    id: t.exposeString('id'),

    name: t.exposeString('name', { nullable: false }),
    displayName: t.exposeString('displayName', { nullable: false }),
    description: t.exposeString('description', { nullable: true }),
    status: t.expose('status', { type: PublicationStatus }),

    scheduledStartAt: t.expose('scheduledStartAt', {
      type: 'Date',
      nullable: true,
    }),
    scheduledEndAt: t.expose('scheduledEndAt', {
      type: 'Date',
      nullable: true,
    }),

    activityInstance: t.expose('activityInstance', {
      type: GroupActivityInstanceRef,
      nullable: true,
    }),

    clues: t.expose('clues', {
      type: [GroupActivityClueRef],
    }),

    stacks: t.expose('stacks', {
      type: [ElementStackRef],
    }),

    course: t.expose('course', {
      type: CourseRef,
    }),

    group: t.expose('group', {
      type: ParticipantGroupRef,
    }),

    escapeRoomConfig: t.expose('escapeRoomConfig', {
      type: EscapeRoomConfigRef,
      nullable: true,
    }),
    // Number of stages of an escape room, including the ones still locked
    escapeRoomStageCount: t.exposeInt('escapeRoomStageCount', {
      nullable: true,
    }),
    escapeRoomAttempts: t.field({
      type: [EscapeRoomAttemptRef],
      nullable: true,
      resolve: async (parent, _args, ctx) => {
        if (!parent.group?.id) return null
        return await ctx.prisma.escapeRoomAttempt.findMany({
          where: {
            groupActivityId: parent.id,
            groupId: parent.group.id,
          },
        })
      },
    }),
  }),
})

// Public facts for the join page of an escape room.
export interface IEscapeRoomJoinInfo {
  id: string
  displayName: string
  teamSource: DB.EscapeTeamSource
  pinRequired: boolean
  scheduledStartAt: Date
  scheduledEndAt: Date
  isJoinable: boolean
}
export const EscapeRoomJoinInfo = builder
  .objectRef<IEscapeRoomJoinInfo>('EscapeRoomJoinInfo')
  .implement({
    fields: (t) => ({
      id: t.exposeID('id'),
      displayName: t.exposeString('displayName'),
      teamSource: t.expose('teamSource', { type: EscapeTeamSource }),
      pinRequired: t.exposeBoolean('pinRequired'),
      scheduledStartAt: t.expose('scheduledStartAt', { type: 'Date' }),
      scheduledEndAt: t.expose('scheduledEndAt', { type: 'Date' }),
      isJoinable: t.exposeBoolean('isJoinable'),
    }),
  })

export interface IActivityTeam {
  id: string
  name: string
  code: string
  memberCount: number
}
export const ActivityTeam = builder
  .objectRef<IActivityTeam>('ActivityTeam')
  .implement({
    fields: (t) => ({
      id: t.exposeID('id'),
      name: t.exposeString('name'),
      code: t.exposeString('code'),
      memberCount: t.exposeInt('memberCount'),
    }),
  })

// The escape room as an anonymous team member sees it.
export interface IActivityTeamPlay {
  id: string
  displayName: string
  description: string | null
  status: DB.PublicationStatus
  isOpen: boolean
  team: IActivityTeam
  clues: DB.GroupActivityClue[]
  stacks: IElementStack[]
  escapeRoomConfig: DB.EscapeRoomConfig | null
  escapeRoomStageCount: number | null
  escapeRoomAttempts: DB.EscapeRoomAttempt[]
}
export const ActivityTeamPlay = builder
  .objectRef<IActivityTeamPlay>('ActivityTeamPlay')
  .implement({
    fields: (t) => ({
      id: t.exposeID('id'),
      displayName: t.exposeString('displayName'),
      description: t.exposeString('description', { nullable: true }),
      status: t.expose('status', { type: PublicationStatus }),
      isOpen: t.exposeBoolean('isOpen'),
      team: t.expose('team', { type: ActivityTeam }),
      clues: t.expose('clues', { type: [GroupActivityClueRef] }),
      stacks: t.expose('stacks', { type: [ElementStackRef] }),
      escapeRoomConfig: t.expose('escapeRoomConfig', {
        type: EscapeRoomConfigRef,
        nullable: true,
      }),
      escapeRoomStageCount: t.exposeInt('escapeRoomStageCount', {
        nullable: true,
      }),
      escapeRoomAttempts: t.expose('escapeRoomAttempts', {
        type: [EscapeRoomAttemptRef],
      }),
    }),
  })

export interface IGroupActivitySummary {
  numOfStartedInstances: number
  numOfSubmissions: number
}
export const GroupActivitySummaryRef = builder.objectRef<IGroupActivitySummary>(
  'GroupActivitySummary'
)
export const GroupActivitySummary = GroupActivitySummaryRef.implement({
  fields: (t) => ({
    numOfStartedInstances: t.exposeInt('numOfStartedInstances'),
    numOfSubmissions: t.exposeInt('numOfSubmissions'),
  }),
})

export const GroupActivityClueInputRef =
  builder.inputRef<GroupActivityClueInputType>('GroupActivityClueInput')
export const GroupActivityClueInput = GroupActivityClueInputRef.implement({
  fields: (t) => ({
    name: t.string({ required: true }),
    displayName: t.string({ required: true }),
    type: t.field({ type: ParameterType, required: true }),
    value: t.string({ required: true }),
    unit: t.string({ required: false }),
  }),
})

export const GroupActivityGradingDecisionInputRef =
  builder.inputRef<GroupActivityGradingDecisionInputType>(
    'GroupActivityGradingDecisionInput'
  )
export const GroupActivityGradingDecisionInput =
  GroupActivityGradingDecisionInputRef.implement({
    fields: (t) => ({
      instanceId: t.int({ required: true }),
      score: t.float({ required: true }),
      feedback: t.string({ required: false }),
    }),
  })

export const GroupActivityGradingInputRef =
  builder.inputRef<GroupActivityGradingInputType>('GroupActivityGradingInput')
export const GroupActivityGradingInput = GroupActivityGradingInputRef.implement(
  {
    fields: (t) => ({
      passed: t.boolean({ required: true }),
      comment: t.string({ required: false }),
      grading: t.field({
        type: [GroupActivityGradingDecisionInputRef],
        required: true,
      }),
    }),
  }
)
