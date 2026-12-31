import type { Hatchet } from '@hatchet-dev/typescript-sdk'
import { PermissionLevel, type PrismaClient } from '@klicker-uzh/prisma/client'
import type {
  CourseProfileContent,
  CourseProfileSource,
} from '@klicker-uzh/types'
import { recomputeDerivedPermissions } from '@klicker-uzh/util'
import type { EventEmitter } from 'events'
import type { ContextWithUser } from '../src/lib/context.js'
import { duplicateCourse } from '../src/services/courseDuplication.js'
import { extractCourseProfile as extractFromDocument } from '../src/services/courseProfileExtraction.js'
import {
  extractCourseProfile,
  getCourseProfile,
  saveCourseProfile,
} from '../src/services/courseProfiles.js'
import { withPermission } from '../src/services/sharing.js'
import {
  initializePrisma,
  seedCourse,
  testCleanup,
  testInitialization,
} from './helpers.js'

vi.mock('../src/services/courseProfileExtraction.js', async (original) => ({
  ...(await original<
    typeof import('../src/services/courseProfileExtraction.js')
  >()),
  extractCourseProfile: vi.fn(),
}))

const source: CourseProfileSource = {
  documentName: 'syllabus.pdf',
  page: 1,
  line: null,
  status: 'FOUND',
}

function content(goal: string): CourseProfileContent {
  return {
    goals: [
      {
        id: 'g1',
        module: 'Module',
        text: goal,
        bloomLevel: null,
        source,
      },
    ],
    topics: [{ id: 't1', period: 'Week 1', title: 'Topic', source: null }],
    audience: null,
    examFormat: null,
    gradedWorkRule: 'STANDARD',
    gradedWorkSource: null,
    catalogueUrl:
      'https://studentservices.uzh.ch/uzh/anonym/vvz/index.html#/details/2026/003/SM/51144540',
  }
}

describe('Course profile', () => {
  let prisma: PrismaClient
  let hatchet: Hatchet
  let emitter: EventEmitter
  let owner: ContextWithUser
  let reader: ContextWithUser
  let courseId: string

  beforeAll(async () => {
    ;({ prisma, hatchet, emitter } = await initializePrisma())
  })

  afterAll(async () => {
    await testCleanup(prisma)
    await prisma.$disconnect()
  })

  beforeEach(async () => {
    const { userOneCtx, userTwoCtx } = await testInitialization(
      prisma,
      hatchet,
      emitter
    )
    owner = {
      ...userOneCtx,
      featureFlags: {
        getAiBetaDecision: () => 'enabled',
        isEnabled: () => true,
        refresh: async () => {},
      },
    }
    reader = userTwoCtx
    await prisma.user.update({
      where: { id: owner.user.sub },
      data: { aiFeaturesEnabled: true, betaEnabled: true },
    })
    courseId = (await seedCourse({}, owner)).id
  })

  afterEach(async () => await testCleanup(prisma))

  function save(goal: string, expectedVersion: number, publish: boolean) {
    return saveCourseProfile(
      { courseId, expectedVersion, content: content(goal), publish },
      owner
    )
  }

  it('keeps the published content until a draft is published', async () => {
    const first = await save('First', 0, true)
    expect(first).toMatchObject({ version: 1, draft: null })

    const edited = await save('Second', 1, false)
    expect(edited.published?.goals[0]?.text).toBe('First')
    expect(edited.draft?.goals[0]?.text).toBe('Second')

    const published = await save('Second', 2, true)
    expect(published.published?.goals[0]?.source).toEqual(source)
    expect(published).toMatchObject({ version: 3, draft: null })
    expect(published.published?.goals[0]?.text).toBe('Second')
  })

  it('rejects a save that is based on an outdated version', async () => {
    await save('First', 0, false)
    const conflict = { extensions: { code: 'COURSE_PROFILE_EDIT_CONFLICT' } }

    await expect(save('Other', 0, false)).rejects.toMatchObject(conflict)
    await save('Second', 1, false)
    await expect(save('Other', 1, true)).rejects.toMatchObject(conflict)

    const stored = await getCourseProfile({ courseId }, owner)
    expect(stored?.draft?.goals[0]?.text).toBe('Second')
    expect(stored?.published).toBeNull()
  })

  it('refuses to save without the AI entitlement', async () => {
    await prisma.user.update({
      where: { id: owner.user.sub },
      data: { aiFeaturesEnabled: false },
    })

    await expect(save('First', 0, false)).rejects.toMatchObject({
      extensions: { code: 'AI_BETA_ACCESS_REQUIRED' },
    })
  })

  describe('extraction', () => {
    const extract = (text = 'Learning goals') =>
      extractCourseProfile(
        {
          document: Buffer.from(text).toString('base64'),
          format: 'TEXT',
          documentName: ' goals.md ',
        },
        owner
      )
    const refused = (code: string) => ({ extensions: { code } })

    beforeEach(async () => {
      await owner.redisExec.del(`course-profile-extractions:${owner.user.sub}`)
      vi.mocked(extractFromDocument)
        .mockReset()
        .mockResolvedValue(content('Goal'))
    })

    it('decodes the document and stores nothing', async () => {
      await expect(extract('Lernziele für Ökonomie')).resolves.toMatchObject({
        goals: [{ text: 'Goal' }],
      })
      expect(extractFromDocument).toHaveBeenCalledWith(
        expect.objectContaining({ pages: ['Lernziele für Ökonomie'] }),
        'goals.md'
      )
      expect(await getCourseProfile({ courseId }, owner)).toBeNull()
    })

    it('calls no model without the AI entitlement or for a large file', async () => {
      await expect(
        extract('x'.repeat(5 * 1024 * 1024 + 1))
      ).rejects.toMatchObject(refused('COURSE_DOCUMENT_TOO_LARGE'))
      await prisma.user.update({
        where: { id: owner.user.sub },
        data: { aiFeaturesEnabled: false },
      })
      await expect(extract()).rejects.toMatchObject(
        refused('AI_BETA_ACCESS_REQUIRED')
      )
      expect(extractFromDocument).not.toHaveBeenCalled()
    })

    it('limits how often a lecturer can call the model', async () => {
      for (let ix = 0; ix < 10; ix++) await extract()

      await expect(extract()).rejects.toMatchObject(
        refused('COURSE_DOCUMENT_RATE_LIMITED')
      )
      expect(extractFromDocument).toHaveBeenCalledTimes(10)
    })

    it('does not expose or log provider error details', async () => {
      const log = vi.spyOn(console, 'error').mockImplementation(() => {})
      vi.mocked(extractFromDocument).mockRejectedValue(
        new Error('secret syllabus')
      )

      const error = await extract().catch((thrown) => thrown)
      expect(error).toMatchObject(refused('COURSE_DOCUMENT_EXTRACTION_FAILED'))
      expect(JSON.stringify([error, log.mock.calls])).not.toContain(
        'secret syllabus'
      )
      log.mockRestore()
    })
  })

  it('hides the profile from people who may only read the course', async () => {
    await save('First', 0, true)
    await prisma.permission.create({
      data: {
        courseId,
        userId: reader.user.sub,
        permissionLevel: PermissionLevel.READ,
      },
    })
    await recomputeDerivedPermissions({ courseId }, prisma)

    const resolve = withPermission(
      (args: { courseId: string }) => ({ courseId: args.courseId }),
      PermissionLevel.WRITE,
      async (_: unknown, args: { courseId: string }, ctx) =>
        getCourseProfile(args, ctx)
    )
    expect(await resolve(null, { courseId }, owner)).not.toBeNull()
    expect(await resolve(null, { courseId }, reader)).toBeNull()
  })

  it('duplicates the profile as a draft without the parts of the old semester', async () => {
    await save('First', 0, true)
    await recomputeDerivedPermissions({ courseId }, prisma)

    const copy = await duplicateCourse(
      {
        sourceCourseId: courseId,
        name: 'Copy',
        displayName: 'Copy',
        startDate: new Date('2027-02-01'),
        endDate: new Date('2027-06-01'),
        isGroupCreationEnabled: false,
        language: 'en',
      } as Parameters<typeof duplicateCourse>[0],
      owner
    )

    const profile = await getCourseProfile({ courseId: copy!.id }, owner)
    expect(profile?.published).toBeNull()
    expect(profile?.draft?.goals[0]?.text).toBe('First')
    expect(profile?.draft?.topics).toEqual([])
    expect(profile?.draft?.catalogueUrl).toBeNull()
  })
})
