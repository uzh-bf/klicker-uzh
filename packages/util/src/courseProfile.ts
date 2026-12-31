import {
  COURSE_PROFILE_BLOOM_LEVELS,
  COURSE_PROFILE_DOCUMENT_NAME_MAX_LENGTH,
  COURSE_PROFILE_GOAL_MAX_LENGTH,
  COURSE_PROFILE_GOAL_MODULE_MAX_LENGTH,
  COURSE_PROFILE_GRADED_WORK_RULES,
  COURSE_PROFILE_MAX_GOALS,
  COURSE_PROFILE_MAX_TOPICS,
  COURSE_PROFILE_NOTE_MAX_LENGTH,
  COURSE_PROFILE_SOURCE_STATUSES,
  COURSE_PROFILE_TOPIC_MAX_LENGTH,
  COURSE_PROFILE_TOPIC_PERIOD_MAX_LENGTH,
  type CourseProfileContent,
  type CourseProfileNote,
  type CourseProfileSource,
} from '@klicker-uzh/types'
import { buildUzhCatalogueLink, parseUzhCatalogueLink } from './uzhCatalogue.js'

const ID_MAX_LENGTH = 64

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseText(value: unknown, field: string, maxLength: number) {
  if (value === undefined || value === null) return null
  if (typeof value !== 'string') throw new Error(`${field} must be a string`)
  const text = value.replace(/\r\n?/g, '\n').trim()
  if (text.length > maxLength) {
    throw new Error(`${field} must be at most ${maxLength} characters long`)
  }
  return text.length > 0 ? text : null
}

function parseRequiredText(value: unknown, field: string, maxLength: number) {
  const text = parseText(value, field, maxLength)
  if (text === null) throw new Error(`${field} must not be empty`)
  return text
}

function parsePosition(value: unknown, field: string) {
  if (value === undefined || value === null) return null
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new Error(`${field} must be a positive integer or null`)
  }
  return value
}

function parseEnum<T extends string>(
  value: unknown,
  field: string,
  allowed: readonly T[]
): T {
  if (!allowed.includes(value as T)) throw new Error(`${field} is invalid`)
  return value as T
}

function parseSource(
  value: unknown,
  field: string
): CourseProfileSource | null {
  if (value === undefined || value === null) return null
  if (!isRecord(value)) throw new Error(`${field} must be an object or null`)
  return {
    documentName: parseText(
      value.documentName,
      `${field}.documentName`,
      COURSE_PROFILE_DOCUMENT_NAME_MAX_LENGTH
    ),
    page: parsePosition(value.page, `${field}.page`),
    line: parsePosition(value.line, `${field}.line`),
    status: parseEnum(
      value.status,
      `${field}.status`,
      COURSE_PROFILE_SOURCE_STATUSES
    ),
  }
}

function parseItems<T extends { id: string }>(
  value: unknown,
  field: string,
  maxItems: number,
  parseItem: (item: Record<string, unknown>, field: string) => Omit<T, 'id'>
): T[] {
  if (!Array.isArray(value)) throw new Error(`${field} must be a list`)
  if (value.length > maxItems) {
    throw new Error(`${field} must contain at most ${maxItems} entries`)
  }
  const ids = new Set<string>()
  return value.map((item, ix) => {
    const itemField = `${field}[${ix}]`
    if (!isRecord(item)) throw new Error(`${itemField} must be an object`)
    const id = parseRequiredText(item.id, `${itemField}.id`, ID_MAX_LENGTH)
    if (ids.has(id)) throw new Error(`${field} must have unique ids`)
    ids.add(id)
    return { id, ...parseItem(item, itemField) } as T
  })
}

function parseNote(value: unknown, field: string): CourseProfileNote | null {
  if (value === undefined || value === null) return null
  if (!isRecord(value)) throw new Error(`${field} must be an object or null`)
  const text = parseText(
    value.text,
    `${field}.text`,
    COURSE_PROFILE_NOTE_MAX_LENGTH
  )
  if (text === null) return null
  return {
    text,
    source: parseSource(value.source, `${field}.source`),
  }
}

function parseCatalogueUrl(value: unknown) {
  if (value === undefined || value === null || value === '') return null
  const link = typeof value === 'string' ? parseUzhCatalogueLink(value) : null
  if (!link?.semester) {
    throw new Error(
      'catalogueUrl must link to a module and semester in the UZH course catalogue'
    )
  }
  return buildUzhCatalogueLink(link.moduleId, link.semester)
}

/** Strictly validates and canonicalizes a complete course profile. */
export function parseCourseProfileContent(
  value: unknown
): CourseProfileContent {
  if (!isRecord(value)) throw new Error('Course profile must be an object')

  const gradedWorkRule = parseEnum(
    value.gradedWorkRule,
    'gradedWorkRule',
    COURSE_PROFILE_GRADED_WORK_RULES
  )
  return {
    goals: parseItems(
      value.goals,
      'goals',
      COURSE_PROFILE_MAX_GOALS,
      (goal, field) => ({
        module: parseText(
          goal.module,
          `${field}.module`,
          COURSE_PROFILE_GOAL_MODULE_MAX_LENGTH
        ),
        text: parseRequiredText(
          goal.text,
          `${field}.text`,
          COURSE_PROFILE_GOAL_MAX_LENGTH
        ),
        bloomLevel:
          goal.bloomLevel === undefined || goal.bloomLevel === null
            ? null
            : parseEnum(
                goal.bloomLevel,
                `${field}.bloomLevel`,
                COURSE_PROFILE_BLOOM_LEVELS
              ),
        source: parseSource(goal.source, `${field}.source`),
      })
    ),
    topics: parseItems(
      value.topics,
      'topics',
      COURSE_PROFILE_MAX_TOPICS,
      (topic, field) => ({
        period: parseText(
          topic.period,
          `${field}.period`,
          COURSE_PROFILE_TOPIC_PERIOD_MAX_LENGTH
        ),
        title: parseRequiredText(
          topic.title,
          `${field}.title`,
          COURSE_PROFILE_TOPIC_MAX_LENGTH
        ),
        source: parseSource(topic.source, `${field}.source`),
      })
    ),
    audience: parseNote(value.audience, 'audience'),
    examFormat: parseNote(value.examFormat, 'examFormat'),
    gradedWorkRule,
    gradedWorkSource:
      gradedWorkRule === 'STANDARD'
        ? null
        : parseSource(value.gradedWorkSource, 'gradedWorkSource'),
    catalogueUrl: parseCatalogueUrl(value.catalogueUrl),
  }
}
