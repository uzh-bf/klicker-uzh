import * as DB from '@klicker-uzh/prisma/client'

export const QUESTIONS_PER_PRACTICE_DAY = 5
export const PRACTICE_DAYS_PER_WEEK = 2
export const SKIPS_PER_STREAK = 2

export interface StudyStreak {
  currentWeeks: number
  longestWeeks: number
  // weeks the current streak can still miss without ending
  skipsLeft: number
  // false once the course has ended
  isGoalActive: boolean
  isBreakWeek: boolean
  practiceDaysThisWeek: number
  practiceDaysPerWeek: number
  questionsToday: number
  questionsPerPracticeDay: number
}

const zurichDateFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Zurich',
})

/** Calendar date in Europe/Zurich as YYYY-MM-DD, which sorts as a string. */
export function zurichDate(value: Date): string {
  return zurichDateFormat.format(value)
}

function addDays(date: string, days: number): string {
  const result = new Date(`${date}T00:00:00Z`)
  result.setUTCDate(result.getUTCDate() + days)
  return result.toISOString().slice(0, 10)
}

function mondayOf(date: string): string {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
  return addDays(date, -((weekday + 6) % 7))
}

/** Gregorian Easter Sunday (Meeus/Jones/Butcher algorithm). */
function easterSunday(year: number): string {
  const a = year % 19
  const b = Math.floor(year / 100)
  const c = year % 100
  const d = Math.floor(b / 4)
  const e = b % 4
  const f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4)
  const k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  const day = ((h + l - 7 * m + 114) % 31) + 1
  return new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10)
}

/**
 * Lecture-free weeks at UZH: the week after Easter Sunday and the weeks that
 * contain Christmas Day or New Year's Day.
 */
export function isBreakWeek(monday: string): boolean {
  const year = Number(monday.slice(0, 4))
  return [
    addDays(easterSunday(year), 1),
    mondayOf(`${year}-12-25`),
    // New Year's Day lies in the following year unless it is a Monday itself
    mondayOf(`${year}-01-01`),
    mondayOf(`${year + 1}-01-01`),
  ].includes(monday)
}

/**
 * Derive the streak from the dates on which the student practised. A week
 * counts once it holds enough practice days. A missed week uses up a skip and,
 * once none is left, ends the streak. Break weeks, weeks the course covers only
 * partly and the running week are never missed.
 */
export function computeStudyStreak({
  practiceDates,
  courseStart,
  courseEnd,
  today,
}: {
  practiceDates: Set<string>
  courseStart: string
  courseEnd: string
  today: string
}) {
  const practiceDaysPerWeek = new Map<string, number>()
  for (const date of practiceDates) {
    if (date < courseStart || date > courseEnd) continue
    const monday = mondayOf(date)
    practiceDaysPerWeek.set(monday, (practiceDaysPerWeek.get(monday) ?? 0) + 1)
  }

  let currentWeeks = 0
  let longestWeeks = 0
  let skipsLeft = SKIPS_PER_STREAK

  const lastDate = today < courseEnd ? today : courseEnd
  for (
    let monday = mondayOf(courseStart);
    monday <= lastDate;
    monday = addDays(monday, 7)
  ) {
    if ((practiceDaysPerWeek.get(monday) ?? 0) >= PRACTICE_DAYS_PER_WEEK) {
      currentWeeks += 1
      longestWeeks = Math.max(longestWeeks, currentWeeks)
      continue
    }

    const sunday = addDays(monday, 6)
    const canBeMissed =
      currentWeeks > 0 &&
      sunday < today &&
      monday >= courseStart &&
      sunday <= courseEnd &&
      !isBreakWeek(monday)
    if (!canBeMissed) continue

    if (skipsLeft > 0) {
      skipsLeft -= 1
    } else {
      currentWeeks = 0
      skipsLeft = SKIPS_PER_STREAK
    }
  }

  return {
    currentWeeks,
    longestWeeks,
    skipsLeft,
    practiceDaysThisWeek: practiceDaysPerWeek.get(mondayOf(today)) ?? 0,
  }
}

type StudyStreakParticipation = Pick<DB.Participation, 'id' | 'courseId'> & {
  course: Pick<
    DB.Course,
    'startDate' | 'endDate' | 'isGamificationEnabled' | 'isAssessmentEnabled'
  >
}

interface StudyStreakDeps {
  prisma: DB.PrismaClient
}

/**
 * Study streaks per participation id. Participations without a streak to show
 * are missing from the result. Errors are logged and yield an empty result, so
 * a streak problem never breaks the page around it.
 */
export async function getStudyStreaks(
  { prisma }: StudyStreakDeps,
  participations: StudyStreakParticipation[],
  now = new Date()
): Promise<Map<number, StudyStreak>> {
  const streaks = new Map<number, StudyStreak>()
  // operator switch to turn streaks off without rolling back a release
  if (process.env.STUDY_STREAKS_ENABLED === 'false') return streaks

  const today = zurichDate(now)
  const eligible = participations.filter(
    ({ course }) =>
      course.isGamificationEnabled &&
      !course.isAssessmentEnabled &&
      zurichDate(course.startDate) <= today
  )
  if (eligible.length === 0) return streaks

  try {
    const [responses, practiceQuestions] = await Promise.all([
      prisma.questionResponseDetail.findMany({
        where: {
          participationId: { in: eligible.map(({ id }) => id) },
          OR: [
            { practiceQuizId: { not: null } },
            { microLearningId: { not: null } },
          ],
          elementInstance: { elementType: { not: DB.ElementType.CONTENT } },
        },
        select: {
          participationId: true,
          elementInstanceId: true,
          createdAt: true,
        },
      }),
      // stacks are linked to the course while their practice quiz is published
      prisma.elementInstance.findMany({
        where: {
          type: DB.ElementInstanceType.PRACTICE_QUIZ,
          elementType: { not: DB.ElementType.CONTENT },
          elementStack: {
            courseId: { in: eligible.map(({ courseId }) => courseId) },
          },
        },
        select: { elementStack: { select: { courseId: true } } },
      }),
    ])

    const questionsByDate = new Map<number, Map<string, Set<number>>>()
    for (const response of responses) {
      const date = zurichDate(response.createdAt)
      const dates = questionsByDate.get(response.participationId) ?? new Map()
      const questions = dates.get(date) ?? new Set<number>()
      questions.add(response.elementInstanceId)
      dates.set(date, questions)
      questionsByDate.set(response.participationId, dates)
    }

    const practicePoolSizes = new Map<string, number>()
    for (const { elementStack } of practiceQuestions) {
      const courseId = elementStack?.courseId
      if (!courseId) continue
      practicePoolSizes.set(
        courseId,
        (practicePoolSizes.get(courseId) ?? 0) + 1
      )
    }

    for (const { id, courseId, course } of eligible) {
      const dates = questionsByDate.get(id) ?? new Map<string, Set<number>>()
      const courseEnd = zurichDate(course.endDate)
      const streak = computeStudyStreak({
        practiceDates: new Set(
          [...dates]
            .filter(
              ([, questions]) => questions.size >= QUESTIONS_PER_PRACTICE_DAY
            )
            .map(([date]) => date)
        ),
        courseStart: zurichDate(course.startDate),
        courseEnd,
        today,
      })

      // the goal is only reachable if the practice pool has enough questions
      // to come back to on a second day
      const isGoalActive =
        today <= courseEnd &&
        (practicePoolSizes.get(courseId) ?? 0) >= QUESTIONS_PER_PRACTICE_DAY
      if (!isGoalActive && streak.longestWeeks === 0) continue

      streaks.set(id, {
        ...streak,
        isGoalActive,
        isBreakWeek: isBreakWeek(mondayOf(today)),
        practiceDaysPerWeek: PRACTICE_DAYS_PER_WEEK,
        questionsToday: dates.get(today)?.size ?? 0,
        questionsPerPracticeDay: QUESTIONS_PER_PRACTICE_DAY,
      })
    }
  } catch (error) {
    console.error('Failed to compute study streaks', error)
    return new Map()
  }

  return streaks
}

export async function getStudyStreak(
  { prisma }: StudyStreakDeps,
  participationId: number
): Promise<StudyStreak | null> {
  const participation = await prisma.participation.findUnique({
    where: { id: participationId },
    select: {
      id: true,
      courseId: true,
      course: {
        select: {
          startDate: true,
          endDate: true,
          isGamificationEnabled: true,
          isAssessmentEnabled: true,
        },
      },
    },
  })
  if (!participation) return null

  const streaks = await getStudyStreaks({ prisma }, [participation])
  return streaks.get(participation.id) ?? null
}
