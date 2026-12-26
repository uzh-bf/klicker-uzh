import * as DB from '@klicker-uzh/prisma/client'
import builder from '../builder.js'
import {
  type ChatbotExamHealth as ChatbotExamHealthShape,
  type ChatbotExamMonitor as ChatbotExamMonitorShape,
  type ChatbotExamStudent as ChatbotExamStudentShape,
  EXAM_ANSWER_PROBLEMS,
  EXAM_HEALTH_STATES,
  EXAM_STUDENT_STATES,
} from '../services/chatbotExamMonitor.js'
import {
  type ChatbotExamConversation as ChatbotExamConversationShape,
  EXAM_QUESTION_OUTCOMES,
} from '../services/chatbotExamReset.js'
import { ChatbotExamScheduleRef, ChatbotStatus } from './resource.js'

export const ChatbotExamStudentState = builder.enumType(
  'ChatbotExamStudentState',
  { values: EXAM_STUDENT_STATES }
)

export const ChatbotExamAnswerProblem = builder.enumType(
  'ChatbotExamAnswerProblem',
  { values: EXAM_ANSWER_PROBLEMS }
)

export const ChatbotExamHealthState = builder.enumType(
  'ChatbotExamHealthState',
  { values: EXAM_HEALTH_STATES }
)

const ChatbotExamServedModel = builder
  .objectRef<ChatbotExamHealthShape['servedModels'][number]>(
    'ChatbotExamServedModel'
  )
  .implement({
    fields: (t) => ({
      modelId: t.exposeString('modelId', { nullable: true }),
      answers: t.exposeInt('answers'),
    }),
  })

const ChatbotExamHealth = builder
  .objectRef<ChatbotExamHealthShape>('ChatbotExamHealth')
  .implement({
    fields: (t) => ({
      state: t.expose('state', { type: ChatbotExamHealthState }),
      completed: t.exposeInt('completed'),
      failed: t.exposeInt('failed'),
      interrupted: t.exposeInt('interrupted'),
      running: t.exposeInt('running'),
      overdue: t.exposeInt('overdue'),
      medianSeconds: t.exposeFloat('medianSeconds', { nullable: true }),
      p95Seconds: t.exposeFloat('p95Seconds', { nullable: true }),
      servedModels: t.expose('servedModels', {
        type: [ChatbotExamServedModel],
      }),
    }),
  })

const ChatbotExamStudent = builder
  .objectRef<ChatbotExamStudentShape>('ChatbotExamStudent')
  .implement({
    fields: (t) => ({
      key: t.exposeString('key'),
      participantId: t.exposeString('participantId', { nullable: true }),
      email: t.exposeString('email', { nullable: true }),
      matriculationNumber: t.exposeString('matriculationNumber', {
        nullable: true,
      }),
      state: t.expose('state', { type: ChatbotExamStudentState }),
      problem: t.expose('problem', {
        type: ChatbotExamAnswerProblem,
        nullable: true,
      }),
      questionCount: t.exposeInt('questionCount'),
      startedAt: t.expose('startedAt', { type: 'Date', nullable: true }),
      lastQuestionAt: t.expose('lastQuestionAt', {
        type: 'Date',
        nullable: true,
      }),
      endsAt: t.expose('endsAt', { type: 'Date', nullable: true }),
    }),
  })

const ChatbotExamUnusedInvitation = builder
  .objectRef<ChatbotExamMonitorShape['unusedInvitations'][number]>(
    'ChatbotExamUnusedInvitation'
  )
  .implement({
    fields: (t) => ({
      key: t.exposeString('key'),
      email: t.exposeString('email'),
      matriculationNumber: t.exposeString('matriculationNumber', {
        nullable: true,
      }),
    }),
  })

export const ChatbotExamMonitor = builder
  .objectRef<ChatbotExamMonitorShape>('ChatbotExamMonitor')
  .implement({
    fields: (t) => ({
      // The chatbot id.
      id: t.exposeID('id'),
      name: t.exposeString('name'),
      courseName: t.exposeString('courseName'),
      status: t.expose('status', { type: ChatbotStatus }),
      generatedAt: t.expose('generatedAt', { type: 'Date' }),
      schedule: t.expose('schedule', { type: ChatbotExamScheduleRef }),
      health: t.expose('health', { type: ChatbotExamHealth }),
      studentCount: t.exposeInt('studentCount'),
      startedCount: t.exposeInt('startedCount'),
      students: t.expose('students', { type: [ChatbotExamStudent] }),
      testAccounts: t.expose('testAccounts', { type: [ChatbotExamStudent] }),
      unusedInvitations: t.expose('unusedInvitations', {
        type: [ChatbotExamUnusedInvitation],
      }),
    }),
  })

export const AssessmentCourseChatbot = builder
  .objectRef<{ id: string; name: string }>('AssessmentCourseChatbot')
  .implement({
    fields: (t) => ({
      id: t.exposeID('id'),
      name: t.exposeString('name'),
    }),
  })

export const ChatConversationResetMode = builder.enumType(
  'ChatConversationResetMode',
  { values: Object.values(DB.ChatConversationResetMode) }
)

export const ChatbotExamQuestionOutcome = builder.enumType(
  'ChatbotExamQuestionOutcome',
  { values: EXAM_QUESTION_OUTCOMES }
)

const ChatbotExamQuestion = builder
  .objectRef<ChatbotExamConversationShape['questions'][number]>(
    'ChatbotExamQuestion'
  )
  .implement({
    fields: (t) => ({
      id: t.exposeID('id'),
      askedAt: t.expose('askedAt', { type: 'Date' }),
      outcome: t.expose('outcome', { type: ChatbotExamQuestionOutcome }),
      preview: t.exposeString('preview'),
    }),
  })

export const ChatbotExamConversation = builder
  .objectRef<ChatbotExamConversationShape>('ChatbotExamConversation')
  .implement({
    fields: (t) => ({
      version: t.exposeString('version'),
      answerRunning: t.exposeBoolean('answerRunning'),
      startedAt: t.expose('startedAt', { type: 'Date', nullable: true }),
      extraTimeMinutes: t.exposeInt('extraTimeMinutes'),
      maxExtraMinutes: t.exposeInt('maxExtraMinutes'),
      questions: t.expose('questions', { type: [ChatbotExamQuestion] }),
    }),
  })

export const ChatConversationReset = builder
  .objectRef<{ id: string }>('ChatConversationReset')
  .implement({ fields: (t) => ({ id: t.exposeID('id') }) })
