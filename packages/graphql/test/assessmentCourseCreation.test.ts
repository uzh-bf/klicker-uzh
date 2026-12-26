import { UserLoginScope, UserRole } from '@klicker-uzh/prisma/client'
import { createYoga } from 'graphql-yoga'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { schema } from '../src/index.js'
import type { ContextWithUser } from '../src/lib/context.js'

const { createCourse } = vi.hoisted(() => ({ createCourse: vi.fn() }))

vi.mock('../src/services/courses.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/services/courses.js')>()),
  createCourse,
}))

async function requestCourse(
  isAssessmentEnabled: boolean | undefined,
  enabledFlags: string[]
) {
  const context = {
    prisma: {
      user: { findUnique: vi.fn(async () => ({ betaEnabled: false })) },
    },
    featureFlags: {
      isEnabled: (key: string) => enabledFlags.includes(key),
      refresh: async () => {},
    },
    user: {
      sub: '00000000-0000-4000-8000-000000000001',
      role: UserRole.USER,
      scope: UserLoginScope.FULL_ACCESS,
      catalystIndividual: false,
      catalystInstitutional: false,
    },
  } as unknown as ContextWithUser
  const yoga = createYoga({ schema, context: () => context })
  const response = await yoga.fetch('http://localhost/graphql', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      query: `
        mutation ($isAssessmentEnabled: Boolean) {
          createCourse(
            name: "Synthetic course"
            displayName: "Synthetic course"
            startDate: "2030-01-01T00:00:00.000Z"
            endDate: "2030-06-01T00:00:00.000Z"
            groupDeadlineDate: "2030-06-01T00:00:00.000Z"
            isGroupCreationEnabled: false
            maxGroupSize: 5
            preferredGroupSize: 3
            language: en
            isGamificationEnabled: false
            isAssessmentEnabled: $isAssessmentEnabled
          ) {
            id
          }
        }
      `,
      variables: { isAssessmentEnabled },
    }),
  })
  return (await response.json()) as {
    data?: { createCourse: { id: string } | null }
    errors?: { extensions?: { code?: string } }[]
  }
}

describe('assessment course creation', () => {
  beforeEach(() => {
    createCourse.mockReset()
    createCourse.mockResolvedValue({ id: 'synthetic-course' })
  })

  it('refuses an assessment course without the feature', async () => {
    const result = await requestCourse(true, [])

    expect(result.errors?.[0]?.extensions?.code).toBe('FORBIDDEN')
    expect(createCourse).not.toHaveBeenCalled()
  })

  it('creates an assessment course with the feature', async () => {
    const result = await requestCourse(true, ['assessment-courses'])

    expect(result.data?.createCourse?.id).toBe('synthetic-course')
    expect(createCourse.mock.calls[0]?.[0]).toMatchObject({
      isAssessmentEnabled: true,
    })
  })

  it.each([
    undefined,
    false,
  ])('creates a regular course without the feature (%s)', async (value) => {
    const result = await requestCourse(value, [])

    expect(result.data?.createCourse?.id).toBe('synthetic-course')
  })
})
