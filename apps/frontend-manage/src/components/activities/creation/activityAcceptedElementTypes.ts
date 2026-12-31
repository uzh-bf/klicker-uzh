import { ActivityType, ElementType } from '@klicker-uzh/graphql/dist/ops'
import type { TestContext } from 'yup'

const PRACTICE_AND_MICROLEARNING_TYPES = [
  ElementType.Sc,
  ElementType.Mc,
  ElementType.Kprim,
  ElementType.Numerical,
  ElementType.FreeText,
  ElementType.Flashcard,
  ElementType.Content,
  ElementType.Selection,
  ElementType.CaseStudy,
]

const GROUP_AND_LIVE_TYPES = [
  ElementType.Sc,
  ElementType.Mc,
  ElementType.Kprim,
  ElementType.Numerical,
  ElementType.FreeText,
  ElementType.Content,
  ElementType.Selection,
  ElementType.CaseStudy,
]

export const activityAcceptedElementTypes: Record<ActivityType, ElementType[]> =
  {
    [ActivityType.PracticeQuiz]: PRACTICE_AND_MICROLEARNING_TYPES,
    [ActivityType.MicroLearning]: PRACTICE_AND_MICROLEARNING_TYPES,
    [ActivityType.GroupActivity]: GROUP_AND_LIVE_TYPES,
    [ActivityType.LiveQuiz]: GROUP_AND_LIVE_TYPES,
  }

export function getActivityAcceptedElementTypes(
  activityType: ActivityType
): ElementType[] {
  return activityAcceptedElementTypes[activityType]
}

// Activity types that can run as an Escape Room additionally accept QR scans
// while that mode is enabled.
const escapeRoomAcceptedElementTypes: Record<ActivityType, ElementType[]> = {
  [ActivityType.PracticeQuiz]: [
    ...PRACTICE_AND_MICROLEARNING_TYPES,
    ElementType.QrScan,
  ],
  [ActivityType.MicroLearning]: [
    ...PRACTICE_AND_MICROLEARNING_TYPES,
    ElementType.QrScan,
  ],
  [ActivityType.GroupActivity]: [...GROUP_AND_LIVE_TYPES, ElementType.QrScan],
  [ActivityType.LiveQuiz]: GROUP_AND_LIVE_TYPES,
}

export function getEscapeRoomAcceptedElementTypes(
  activityType: ActivityType
): ElementType[] {
  return escapeRoomAcceptedElementTypes[activityType]
}

// A QR scan stays in the form when the lecturer turns Escape Room mode off
// after adding it, so the wizard has to reject it before submitting.
export function isElementTypeAllowedByMode(
  type: string | undefined,
  context: TestContext
): boolean {
  if (type !== ElementType.QrScan) return true
  return !!context.from?.some(({ value }) => value?.isEscapeRoom === true)
}
