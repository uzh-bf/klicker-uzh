import {
  COURSE_PROFILE_GRADED_WORK_RULES,
  COURSE_PROFILE_SOURCE_STATUSES,
  type CourseProfileContent as CourseProfileContentShape,
  type CourseProfileGoal as CourseProfileGoalShape,
  type CourseProfileNote as CourseProfileNoteShape,
  type CourseProfileSource as CourseProfileSourceShape,
  type CourseProfileTopic as CourseProfileTopicShape,
} from '@klicker-uzh/types'
import builder from '../builder.js'
import { COURSE_DOCUMENT_FORMATS } from '../services/courseProfileExtraction.js'
import type { ICourseProfile } from '../services/courseProfiles.js'
import { ElementGenerationBloomLevel } from './elementGeneration.js'

export const CourseProfileGradedWorkRule = builder.enumType(
  'CourseProfileGradedWorkRule',
  { values: COURSE_PROFILE_GRADED_WORK_RULES }
)

export const CourseProfileSourceStatus = builder.enumType(
  'CourseProfileSourceStatus',
  { values: COURSE_PROFILE_SOURCE_STATUSES }
)

const CourseProfileSource = builder
  .objectRef<CourseProfileSourceShape>('CourseProfileSource')
  .implement({
    fields: (t) => ({
      documentName: t.exposeString('documentName', { nullable: true }),
      page: t.exposeInt('page', { nullable: true }),
      line: t.exposeInt('line', { nullable: true }),
      status: t.expose('status', { type: CourseProfileSourceStatus }),
    }),
  })

const CourseProfileGoal = builder
  .objectRef<CourseProfileGoalShape>('CourseProfileGoal')
  .implement({
    fields: (t) => ({
      id: t.exposeID('id'),
      module: t.exposeString('module', { nullable: true }),
      text: t.exposeString('text'),
      bloomLevel: t.expose('bloomLevel', {
        type: ElementGenerationBloomLevel,
        nullable: true,
      }),
      source: t.expose('source', { type: CourseProfileSource, nullable: true }),
    }),
  })

const CourseProfileTopic = builder
  .objectRef<CourseProfileTopicShape>('CourseProfileTopic')
  .implement({
    fields: (t) => ({
      id: t.exposeID('id'),
      period: t.exposeString('period', { nullable: true }),
      title: t.exposeString('title'),
      source: t.expose('source', { type: CourseProfileSource, nullable: true }),
    }),
  })

const CourseProfileNote = builder
  .objectRef<CourseProfileNoteShape>('CourseProfileNote')
  .implement({
    fields: (t) => ({
      text: t.exposeString('text'),
      source: t.expose('source', { type: CourseProfileSource, nullable: true }),
    }),
  })

export const CourseProfileContent = builder
  .objectRef<CourseProfileContentShape>('CourseProfileContent')
  .implement({
    fields: (t) => ({
      goals: t.expose('goals', { type: [CourseProfileGoal] }),
      topics: t.expose('topics', { type: [CourseProfileTopic] }),
      audience: t.expose('audience', {
        type: CourseProfileNote,
        nullable: true,
      }),
      examFormat: t.expose('examFormat', {
        type: CourseProfileNote,
        nullable: true,
      }),
      gradedWorkRule: t.expose('gradedWorkRule', {
        type: CourseProfileGradedWorkRule,
      }),
      gradedWorkSource: t.expose('gradedWorkSource', {
        type: CourseProfileSource,
        nullable: true,
      }),
      catalogueUrl: t.exposeString('catalogueUrl', { nullable: true }),
    }),
  })

export const CourseProfile = builder
  .objectRef<ICourseProfile>('CourseProfile')
  .implement({
    fields: (t) => ({
      id: t.exposeID('courseId'),
      version: t.exposeInt('version'),
      draft: t.expose('draft', { type: CourseProfileContent, nullable: true }),
      published: t.expose('published', {
        type: CourseProfileContent,
        nullable: true,
      }),
      publishedAt: t.expose('publishedAt', { type: 'Date', nullable: true }),
    }),
  })

export const CourseDocumentFormat = builder.enumType('CourseDocumentFormat', {
  values: COURSE_DOCUMENT_FORMATS,
})

const CourseProfileSourceInput = builder.inputType('CourseProfileSourceInput', {
  fields: (t) => ({
    documentName: t.string({ required: false }),
    page: t.int({ required: false }),
    line: t.int({ required: false }),
    status: t.field({ type: CourseProfileSourceStatus, required: true }),
  }),
})

const CourseProfileGoalInput = builder.inputType('CourseProfileGoalInput', {
  fields: (t) => ({
    id: t.string({ required: true }),
    module: t.string({ required: false }),
    text: t.string({ required: true }),
    bloomLevel: t.field({ type: ElementGenerationBloomLevel, required: false }),
    source: t.field({ type: CourseProfileSourceInput, required: false }),
  }),
})

const CourseProfileTopicInput = builder.inputType('CourseProfileTopicInput', {
  fields: (t) => ({
    id: t.string({ required: true }),
    period: t.string({ required: false }),
    title: t.string({ required: true }),
    source: t.field({ type: CourseProfileSourceInput, required: false }),
  }),
})

const CourseProfileNoteInput = builder.inputType('CourseProfileNoteInput', {
  fields: (t) => ({
    text: t.string({ required: true }),
    source: t.field({ type: CourseProfileSourceInput, required: false }),
  }),
})

export const CourseProfileContentInput = builder.inputType(
  'CourseProfileContentInput',
  {
    fields: (t) => ({
      goals: t.field({ type: [CourseProfileGoalInput], required: true }),
      topics: t.field({ type: [CourseProfileTopicInput], required: true }),
      audience: t.field({ type: CourseProfileNoteInput, required: false }),
      examFormat: t.field({ type: CourseProfileNoteInput, required: false }),
      gradedWorkRule: t.field({
        type: CourseProfileGradedWorkRule,
        required: true,
      }),
      gradedWorkSource: t.field({
        type: CourseProfileSourceInput,
        required: false,
      }),
      catalogueUrl: t.string({ required: false }),
    }),
  }
)
