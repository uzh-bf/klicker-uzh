import { ArtifactServiceError } from '@klicker-uzh/util/artifact-service'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  configured: true,
  findFirst: vi.fn(),
  upsert: vi.fn(),
  createClient: vi.fn(),
  service: { remix: vi.fn(), source: vi.fn(), revise: vi.fn() },
}))

vi.mock('@klicker-uzh/prisma', () => ({
  prisma: {
    courseArtifact: { findFirst: mocks.findFirst },
    courseArtifactWork: { upsert: mocks.upsert },
  },
}))
vi.mock('@klicker-uzh/util/artifact-service', async (original) => ({
  ...(await original<object>()),
  isArtifactServiceConfigured: () => mocks.configured,
  createArtifactServiceClient: mocks.createClient,
}))

import {
  createCourseArtifactTools,
  findOpenCourseArtifact,
} from '../src/services/courseArtifactTools'

const COURSE_ARTIFACT = '6a4e3f0e-7e0d-4a55-9c58-5f8f7d0c2b11'
const artifact = {
  id: COURSE_ARTIFACT,
  title: 'Bond hedge',
  deploymentId: 'deployment',
}
const own = { id: 'own', revisionId: 'r1', version: 1 }

function tools() {
  return createCourseArtifactTools({
    artifact,
    courseId: 'course',
    participantId: 'participant',
  })
}
const call = (toolCallId: string) =>
  ({ toolCallId, messages: [], context: undefined }) as any

beforeEach(() => {
  vi.clearAllMocks()
  mocks.configured = true
  mocks.createClient.mockReturnValue(mocks.service)
  mocks.service.remix.mockResolvedValue(own)
})

describe('findOpenCourseArtifact', () => {
  const find = (courseArtifactId: string) =>
    findOpenCourseArtifact({
      courseArtifactId,
      courseId: 'course',
      participantId: 'participant',
    })

  it('looks only at the course of the chatbot', async () => {
    mocks.findFirst.mockResolvedValue(artifact)
    await expect(find(COURSE_ARTIFACT)).resolves.toEqual(artifact)
    expect(mocks.findFirst.mock.calls[0]![0].where).toMatchObject({
      id: COURSE_ARTIFACT,
      courseId: 'course',
    })
  })

  it('offers nothing without the service or with an invalid id', async () => {
    await expect(find('not-an-id')).resolves.toBeNull()
    mocks.configured = false
    await expect(find(COURSE_ARTIFACT)).resolves.toBeNull()
    expect(mocks.findFirst).not.toHaveBeenCalled()
  })
})

describe('artifact tools', () => {
  it('reads a long page in parts', async () => {
    const html = 'a'.repeat(24_000) + 'end'
    mocks.service.source.mockResolvedValue({ html })
    const result = await tools().read_artifact.execute!({ part: 2 }, call('c'))
    expect(result).toEqual({ version: 1, part: 2, parts: 2, html: 'end' })
  })

  it('changes only the own version and repeats safely', async () => {
    mocks.service.revise.mockResolvedValue({ version: 2 })
    const input = {
      expectedVersion: 1,
      edits: [{ oldText: 'a', newText: 'b' }],
    }
    await expect(
      tools().change_artifact.execute!(input, call('call-1'))
    ).resolves.toEqual({
      kind: 'artifact-updated',
      courseArtifactId: COURSE_ARTIFACT,
      version: 2,
    })
    expect(mocks.createClient).toHaveBeenCalledWith({
      id: 'participant',
      role: 'participant',
      courseId: 'course',
    })
    // The call id makes a repeated request of the same tool call harmless.
    expect(mocks.service.revise).toHaveBeenCalledWith('own', input, 'call-1')
  })

  it('tells the model why a change was refused', async () => {
    mocks.service.revise.mockRejectedValue(
      Object.assign(Object.create(ArtifactServiceError.prototype), {
        message: 'The text occurs twice.',
      })
    )
    await expect(
      tools().change_artifact.execute!(
        { expectedVersion: 1, edits: [{ oldText: 'a', newText: 'b' }] },
        call('call-2')
      )
    ).resolves.toEqual({
      kind: 'artifact-refused',
      reason: 'The text occurs twice.',
    })
  })
})
