import type { ElementGenerationBloomLevel } from './elementGeneration.js'

export const COURSE_PROFILE_MAX_GOALS = 60
export const COURSE_PROFILE_GOAL_MAX_LENGTH = 500
export const COURSE_PROFILE_GOAL_MODULE_MAX_LENGTH = 120
export const COURSE_PROFILE_MAX_TOPICS = 40
export const COURSE_PROFILE_TOPIC_MAX_LENGTH = 200
export const COURSE_PROFILE_TOPIC_PERIOD_MAX_LENGTH = 40
export const COURSE_PROFILE_NOTE_MAX_LENGTH = 1000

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

export type CourseProfileGoal = {
  /** Stable across edits, so that other features can refer to a goal. */
  id: string
  /** Module, chapter or topic block that the document lists the goal under. */
  module: string | null
  text: string
  bloomLevel: ElementGenerationBloomLevel | null
  /** Page of the uploaded document that states the goal. */
  sourcePage: number | null
}

export type CourseProfileTopic = {
  id: string
  /** Free text such as "Week 3"; never a calendar date the chatbot may cite. */
  period: string | null
  title: string
  sourcePage: number | null
}

export type CourseProfileNote = {
  text: string
  sourcePage: number | null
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
  sourceFileName: string | null
}

/** A profile proposed from an uploaded document, for the lecturer to review. */
export type CourseProfileExtraction = {
  profile: Omit<CourseProfileContent, 'sourceFileName'>
  /**
   * Proposals whose supporting passage was not found in the document: goal and
   * topic ids, or the field name of a note or rule.
   */
  unsupported: string[]
}
