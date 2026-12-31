import type { ElementGenerationBloomLevel } from './elementGeneration.js'

export const COURSE_PROFILE_MAX_GOALS = 60
export const COURSE_PROFILE_GOAL_MAX_LENGTH = 500
export const COURSE_PROFILE_GOAL_MODULE_MAX_LENGTH = 120
export const COURSE_PROFILE_MAX_TOPICS = 40
export const COURSE_PROFILE_TOPIC_MAX_LENGTH = 200
export const COURSE_PROFILE_TOPIC_PERIOD_MAX_LENGTH = 40
export const COURSE_PROFILE_NOTE_MAX_LENGTH = 1000
export const COURSE_PROFILE_DOCUMENT_NAME_MAX_LENGTH = 255

export const COURSE_PROFILE_BLOOM_LEVELS = [
  'remember',
  'understand',
  'apply',
  'analyze',
  'evaluate',
] as const satisfies readonly ElementGenerationBloomLevel[]

/**
 * How far help with graded work may go. Every value restricts the standard
 * behavior; none can loosen it, so a wrong proposal is never unsafe.
 */
export const COURSE_PROFILE_GRADED_WORK_RULES = [
  'STANDARD',
  'HINTS_ONLY',
  'NO_HELP',
] as const
export type CourseProfileGradedWorkRule =
  (typeof COURSE_PROFILE_GRADED_WORK_RULES)[number]

/**
 * FOUND: the document states the entry at the given place. NOT_FOUND: the model
 * proposed it, but its passage is not in the document. EDITED: the lecturer has
 * changed the wording since, so the document no longer proves it.
 */
export const COURSE_PROFILE_SOURCE_STATUSES = [
  'FOUND',
  'NOT_FOUND',
  'EDITED',
] as const
export type CourseProfileSourceStatus =
  (typeof COURSE_PROFILE_SOURCE_STATUSES)[number]

/** Where an entry comes from. Entries that a lecturer wrote have no source. */
export type CourseProfileSource = {
  /** Null for pasted text without a name. */
  documentName: string | null
  page: number | null
  /** Text files have no pages, so they are cited by line. */
  line: number | null
  status: CourseProfileSourceStatus
}

export type CourseProfileGoal = {
  /** Stable across edits, so that other features can refer to a goal. */
  id: string
  /** Module, chapter or topic block that the document lists the goal under. */
  module: string | null
  text: string
  bloomLevel: ElementGenerationBloomLevel | null
  source: CourseProfileSource | null
}

export type CourseProfileTopic = {
  id: string
  /** Free text such as "Week 3"; never a calendar date the chatbot may cite. */
  period: string | null
  title: string
  source: CourseProfileSource | null
}

export type CourseProfileNote = {
  text: string
  source: CourseProfileSource | null
}

/**
 * Reviewed course facts that steer AI features. Dates, rooms and contacts stay
 * out: those are answered from the cited documents.
 */
export type CourseProfileContent = {
  goals: CourseProfileGoal[]
  topics: CourseProfileTopic[]
  audience: CourseProfileNote | null
  examFormat: CourseProfileNote | null
  gradedWorkRule: CourseProfileGradedWorkRule
  /** Always null for the standard rule, which no document has to support. */
  gradedWorkSource: CourseProfileSource | null
  /** Module page in the UZH course catalogue, always for one semester. */
  catalogueUrl: string | null
}
