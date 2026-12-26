import {
  COURSE_PROFILE_GRADED_WORK_RULES,
  type CourseProfileContent as CourseProfileContentShape,
  type CourseProfileExtraction as CourseProfileExtractionShape,
  type CourseProfileGoal as CourseProfileGoalShape,
  type CourseProfileNote as CourseProfileNoteShape,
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
      sourcePage: t.exposeInt('sourcePage', { nullable: true }),
    }),
  })

const CourseProfileTopic = builder
  .objectRef<CourseProfileTopicShape>('CourseProfileTopic')
  .implement({
    fields: (t) => ({
      id: t.exposeID('id'),
      period: t.exposeString('period', { nullable: true }),
      title: t.exposeString('title'),
      sourcePage: t.exposeInt('sourcePage', { nullable: true }),
    }),
  })

const CourseProfileNote = builder
  .objectRef<CourseProfileNoteShape>('CourseProfileNote')
  .implement({
    fields: (t) => ({
      text: t.exposeString('text'),
      sourcePage: t.exposeInt('sourcePage', { nullable: true }),
    }),
  })

const CourseProfileContent = builder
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
      sourceFileName: t.exposeString('sourceFileName', { nullable: true }),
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

export const CourseProfileExtraction = builder
  .objectRef<CourseProfileExtractionShape>('CourseProfileExtraction')
  .implement({
    fields: (t) => ({
      profile: t.field({
        type: CourseProfileContent,
        resolve: ({ profile }) => ({ ...profile, sourceFileName: null }),
      }),
      unsupported: t.exposeStringList('unsupported', {
        description:
          'Goal and topic ids, or field names, whose supporting passage was not found in the document.',
      }),
    }),
  })

const CourseProfileGoalInput = builder.inputType('CourseProfileGoalInput', {
  fields: (t) => ({
    id: t.string({ required: true }),
    module: t.string({ required: false }),
    text: t.string({ required: true }),
    bloomLevel: t.field({ type: ElementGenerationBloomLevel, required: false }),
    sourcePage: t.int({ required: false }),
  }),
})

const CourseProfileTopicInput = builder.inputType('CourseProfileTopicInput', {
  fields: (t) => ({
    id: t.string({ required: true }),
    period: t.string({ required: false }),
    title: t.string({ required: true }),
    sourcePage: t.int({ required: false }),
  }),
})

const CourseProfileNoteInput = builder.inputType('CourseProfileNoteInput', {
  fields: (t) => ({
    text: t.string({ required: true }),
    sourcePage: t.int({ required: false }),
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
      sourceFileName: t.string({ required: false }),
    }),
  }
)
