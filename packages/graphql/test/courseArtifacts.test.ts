import { generateKeyPairSync, randomUUID } from 'node:crypto'
import type { EventEmitter } from 'node:events'
import type { Hatchet } from '@hatchet-dev/typescript-sdk'
import { type PrismaClient, UserRole } from '@klicker-uzh/prisma/client'
import type { ContextWithUser } from '../src/lib/context.js'
import * as CourseArtifacts from '../src/services/courseArtifacts.js'
import {
  initializePrisma,
  seedCourse,
  testCleanup,
  testInitialization,
} from './helpers.js'

type Call = { method: string; path: string; body: any; claims: any }

/**
 * Stands in for the artifact service. It keeps only what these tests need;
 * its own rules are tested with the service.
 */
function createFakeService() {
  const calls: Call[] = []
  const heads = new Map<string, { version: number; revisionId: string }>()
  let refusal: { status: number; code: string } | null = null

  const revision = (id: string) => ({
    ...heads.get(id)!,
    id,
    artifactId: id,
    title: 'Title',
    digest: `digest-${heads.get(id)!.version}`,
    html: `<p>version ${heads.get(id)!.version}</p>`,
    blocked: false,
    updatedAt: new Date().toISOString(),
  })
  const create = () => {
    const id = randomUUID()
    heads.set(id, { version: 1, revisionId: randomUUID() })
    return id
  }
  const change = (id: string) =>
    heads.set(id, {
      version: heads.get(id)!.version + 1,
      revisionId: randomUUID(),
    })

  const fetch = async (input: any, init: any) => {
    const path = new URL(String(input)).pathname.replace('/api/v1', '')
    const token = init.headers.authorization.slice(7)
    const call: Call = {
      method: init.method,
      path,
      body: init.body ? JSON.parse(init.body) : undefined,
      claims: JSON.parse(
        Buffer.from(token.split('.')[1], 'base64url').toString()
      ),
    }
    calls.push(call)
    if (refusal)
      return Response.json(
        { error: { code: refusal.code, message: 'Refused.' } },
        { status: refusal.status }
      )

    const [, kind, id, action] = path.split('/') as string[]
    if (kind === 'artifacts' && !id) return Response.json(revision(create()))
    if (kind === 'artifacts' && !action) return Response.json(revision(id!))
    if (action === 'deployments')
      return Response.json({
        id: randomUUID(),
        revisionId: call.body.revisionId,
      })
    if (action === 'remix') return Response.json(revision(create()))
    if (action === 'hand-ins')
      return Response.json(revision(call.body.artifactId))
    return Response.json({ url: `https://artifacts.test${path}` })
  }
  return {
    calls,
    change,
    create,
    fetch,
    refuse: (next: typeof refusal) => {
      refusal = next
    },
  }
}

describe('Artifacts in courses', () => {
  let prisma: PrismaClient
  let hatchet: Hatchet
  let emitter: EventEmitter
  let lecturer: ContextWithUser
  let service: ReturnType<typeof createFakeService>

  beforeAll(async () => {
    ;({ prisma, hatchet, emitter } = await initializePrisma())
    const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
    vi.stubEnv('ARTIFACT_SERVICE_URL', 'http://artifacts.test')
    vi.stubEnv('ARTIFACT_SERVICE_AUDIENCE', 'https://artifacts.test/api')
    vi.stubEnv('ARTIFACT_SERVICE_ISSUER', 'https://klicker.test')
    vi.stubEnv(
      'ARTIFACT_SERVICE_SIGNING_KEY',
      privateKey.export({ type: 'pkcs8', format: 'pem' }) as string
    )
  })

  beforeEach(async () => {
    ;({ userOneCtx: lecturer } = await testInitialization(
      prisma,
      hatchet,
      emitter
    ))
    service = createFakeService()
    vi.stubGlobal('fetch', service.fetch)
  })

  afterEach(async () => {
    vi.unstubAllGlobals()
    await testCleanup(prisma)
  })

  afterAll(async () => {
    vi.unstubAllEnvs()
    await prisma.$disconnect()
  })

  async function student(courseId?: string, isActive = true) {
    const { id } = await prisma.participant.create({
      data: {
        username: `artifact-${randomUUID().slice(0, 8)}`,
        password: 'not-used',
        participations: courseId
          ? { create: { courseId, isActive } }
          : undefined,
      },
    })
    return {
      ...lecturer,
      user: { sub: id, role: UserRole.PARTICIPANT },
    } as unknown as ContextWithUser
  }

  async function addArtifact(
    input: Partial<CourseArtifacts.AddCourseArtifactArgs> = {}
  ) {
    const course = await seedCourse({}, lecturer)
    const artifact = await CourseArtifacts.addCourseArtifact(
      {
        courseId: course.id,
        title: 'Bond hedge',
        html: '<p>starter</p>',
        isHandInEnabled: true,
        ...input,
      },
      lecturer
    )
    return { courseId: course.id, id: artifact.id, artifact }
  }

  const code = (value: string) => ({ extensions: { code: value } })

  it('stores a pasted page only as a reference', async () => {
    const { courseId, artifact } = await addArtifact()

    const stored = await prisma.courseArtifact.findUniqueOrThrow({
      where: { id: artifact.id },
    })
    expect(JSON.stringify(stored)).not.toContain('starter')
    expect(service.calls[0]).toMatchObject({
      method: 'POST',
      path: '/artifacts',
      claims: {
        sub: lecturer.user.sub,
        role: 'lecturer',
        course: { id: courseId, role: 'lecturer' },
      },
    })
  })

  it('refuses a second copy, assessment courses and unclear input', async () => {
    const artifactId = service.create()
    const { courseId } = await addArtifact({ artifactId, html: null })
    const input = { courseId, title: 'Again', isHandInEnabled: false }
    await expect(
      CourseArtifacts.addCourseArtifact({ ...input, artifactId }, lecturer)
    ).rejects.toMatchObject(code('ARTIFACT_ALREADY_ADDED'))
    await expect(
      CourseArtifacts.addCourseArtifact(input, lecturer)
    ).rejects.toMatchObject(code('ARTIFACT_INVALID_REQUEST'))

    const assessment = await seedCourse({ isAssessmentEnabled: true }, lecturer)
    await expect(
      CourseArtifacts.addCourseArtifact(
        { ...input, courseId: assessment.id, artifactId },
        lecturer
      )
    ).rejects.toMatchObject(code('ARTIFACT_ASSESSMENT_COURSE'))
  })

  it('adds an artifact once when two lecturers add it at the same time', async () => {
    const artifactId = service.create()
    const { id: courseId } = await seedCourse({}, lecturer)
    const input = {
      courseId,
      title: 'Bond',
      artifactId,
      isHandInEnabled: false,
    }
    const results = await Promise.allSettled([
      CourseArtifacts.addCourseArtifact(input, lecturer),
      CourseArtifacts.addCourseArtifact(input, lecturer),
    ])
    expect(results.filter(({ status }) => status === 'rejected')).toMatchObject(
      [{ reason: code('ARTIFACT_ALREADY_ADDED') }]
    )

    const [added] = await prisma.courseArtifact.findMany({
      where: { courseId },
    })
    await CourseArtifacts.withdrawCourseArtifact(
      { courseId, id: added!.id },
      lecturer
    )
    await expect(
      CourseArtifacts.addCourseArtifact(input, lecturer)
    ).resolves.toMatchObject({ artifactId })
  })

  it('is off for saved links too once its settings are removed', async () => {
    const { courseId, id } = await addArtifact()
    const participant = await student(courseId)
    await CourseArtifacts.remixCourseArtifact({ id }, participant)
    await CourseArtifacts.handInCourseArtifact({ id }, participant)
    const work = await prisma.courseArtifactWork.findFirstOrThrow()
    const url = process.env.ARTIFACT_SERVICE_URL
    vi.stubEnv('ARTIFACT_SERVICE_URL', '')
    try {
      for (const list of [
        CourseArtifacts.getCourseArtifacts({ courseId }, lecturer),
        CourseArtifacts.getCourseArtifactHandIns({ courseId, id }, lecturer),
        CourseArtifacts.getParticipantCourseArtifacts(
          { courseId },
          participant
        ),
      ])
        await expect(list).resolves.toEqual([])
      const review = {
        courseId,
        handInId: work.id,
        revisionId: work.handedInRevisionId!,
      }
      const reply = { id, requestId: randomUUID(), messages: [] }
      for (const attempt of [
        () => CourseArtifacts.getParticipantCourseArtifact({ id }, participant),
        () => CourseArtifacts.replyInCourseArtifact(reply, participant),
        () => CourseArtifacts.reviewCourseArtifactHandIn(review, lecturer),
        () =>
          CourseArtifacts.withdrawCourseArtifact({ courseId, id }, lecturer),
      ])
        await expect(attempt()).rejects.toMatchObject(
          code('ARTIFACT_NOT_FOUND')
        )
    } finally {
      vi.stubEnv('ARTIFACT_SERVICE_URL', url)
    }
  })

  it('shows an artifact to every participant of the course and nobody else', async () => {
    const { courseId, id } = await addArtifact()
    const offLeaderboard = await student(courseId, false)
    const outsider = await student()

    await expect(
      CourseArtifacts.getParticipantCourseArtifacts(
        { courseId },
        offLeaderboard
      )
    ).resolves.toHaveLength(1)
    await expect(
      CourseArtifacts.openParticipantCourseArtifact(
        { id, remix: false },
        offLeaderboard
      )
    ).resolves.toHaveProperty('url')

    await expect(
      CourseArtifacts.getParticipantCourseArtifacts({ courseId }, outsider)
    ).resolves.toEqual([])
    const callsBefore = service.calls.length
    await Promise.all(
      [
        CourseArtifacts.openParticipantCourseArtifact(
          { id, remix: false },
          outsider
        ),
        CourseArtifacts.remixCourseArtifact({ id }, outsider),
        CourseArtifacts.handInCourseArtifact({ id }, outsider),
      ].map((attempt) =>
        expect(attempt).rejects.toMatchObject(code('ARTIFACT_NOT_FOUND'))
      )
    )
    expect(service.calls).toHaveLength(callsBefore)
  })

  it('freezes a hand-in and ties the review to it', async () => {
    const { courseId, id } = await addArtifact()
    const participant = await student(courseId)
    await CourseArtifacts.remixCourseArtifact({ id }, participant)
    await CourseArtifacts.remixCourseArtifact({ id }, participant)
    const work = await prisma.courseArtifactWork.findFirstOrThrow()
    expect(service.calls.filter((c) => c.path.endsWith('/remix'))).toHaveLength(
      1
    )

    service.change(work.artifactId)
    await CourseArtifacts.handInCourseArtifact({ id }, participant)
    service.change(work.artifactId)
    const frozen = await prisma.courseArtifactWork.findFirstOrThrow()
    expect(frozen).toMatchObject({
      handedInVersion: 2,
      handedInHtml: '<p>version 2</p>',
    })

    const [handIn] = await CourseArtifacts.getCourseArtifactHandIns(
      { courseId, id },
      lecturer
    )
    const view = await CourseArtifacts.openCourseArtifactHandIn(
      { courseId, handInId: handIn!.id },
      lecturer
    )
    expect(view.url).toContain(frozen.handedInRevisionId!)

    // the student hands in version 3 while the lecturer looks at version 2
    await CourseArtifacts.handInCourseArtifact({ id }, participant)
    const review = { courseId, handInId: handIn!.id, points: 8, feedback: 'ok' }
    await expect(
      CourseArtifacts.reviewCourseArtifactHandIn(
        { ...review, revisionId: handIn!.handedInRevisionId! },
        lecturer
      )
    ).rejects.toMatchObject(code('ARTIFACT_HAND_IN_CHANGED'))

    const [latest] = await CourseArtifacts.getCourseArtifactHandIns(
      { courseId, id },
      lecturer
    )
    await CourseArtifacts.reviewCourseArtifactHandIn(
      { ...review, revisionId: latest!.handedInRevisionId! },
      lecturer
    )
    await expect(
      CourseArtifacts.getParticipantCourseArtifact({ id }, participant)
    ).resolves.toMatchObject({ points: 8, feedback: 'ok', isHandInOpen: false })
    await expect(
      CourseArtifacts.handInCourseArtifact({ id }, participant)
    ).rejects.toMatchObject(code('ARTIFACT_HAND_IN_CLOSED'))
  })

  it('stores nothing when the service refuses an unchanged hand-in', async () => {
    const { courseId, id } = await addArtifact()
    const participant = await student(courseId)
    await CourseArtifacts.remixCourseArtifact({ id }, participant)
    service.refuse({ status: 422, code: 'unchanged' })
    await expect(
      CourseArtifacts.handInCourseArtifact({ id }, participant)
    ).rejects.toMatchObject(code('ARTIFACT_UNCHANGED'))
    await expect(
      prisma.courseArtifactWork.findFirstOrThrow()
    ).resolves.toMatchObject({ handedInAt: null, handedInHtml: null })
  })

  it('refuses hand-ins after the deadline', async () => {
    const { courseId, id } = await addArtifact({
      handInDeadline: new Date(Date.now() - 1000),
    })
    const participant = await student(courseId)
    await CourseArtifacts.remixCourseArtifact({ id }, participant)
    await expect(
      CourseArtifacts.handInCourseArtifact({ id }, participant)
    ).rejects.toMatchObject(code('ARTIFACT_HAND_IN_CLOSED'))
  })

  it('hides a withdrawn artifact from students and keeps hand-ins', async () => {
    const { courseId, id } = await addArtifact()
    const participant = await student(courseId)
    await CourseArtifacts.remixCourseArtifact({ id }, participant)
    await CourseArtifacts.handInCourseArtifact({ id }, participant)

    // the service refuses when another lecturer owns the artifact
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    service.refuse({ status: 404, code: 'not_found' })
    await CourseArtifacts.withdrawCourseArtifact({ courseId, id }, lecturer)
    service.refuse(null)

    await expect(
      CourseArtifacts.openParticipantCourseArtifact(
        { id, remix: false },
        participant
      )
    ).rejects.toMatchObject(code('ARTIFACT_NOT_FOUND'))
    await expect(
      CourseArtifacts.getCourseArtifactHandIns({ courseId, id }, lecturer)
    ).resolves.toHaveLength(1)
  })

  it('does not reach into another course', async () => {
    const { courseId, id } = await addArtifact()
    const participant = await student(courseId)
    await CourseArtifacts.remixCourseArtifact({ id }, participant)
    await CourseArtifacts.handInCourseArtifact({ id }, participant)
    const work = await prisma.courseArtifactWork.findFirstOrThrow()
    const other = await seedCourse({}, lecturer)
    const args = { courseId: other.id, id, handInId: work.id }

    await expect(
      CourseArtifacts.getCourseArtifactHandIns(args, lecturer)
    ).resolves.toEqual([])
    await Promise.all(
      [
        CourseArtifacts.openCourseArtifact(args, lecturer),
        CourseArtifacts.openCourseArtifactHandIn(args, lecturer),
        CourseArtifacts.withdrawCourseArtifact(args, lecturer),
      ].map((attempt) =>
        expect(attempt).rejects.toMatchObject(code('ARTIFACT_NOT_FOUND'))
      )
    )
  })

  it('asks the course chatbot for a reply on behalf of one participant', async () => {
    const { courseId, id } = await addArtifact()
    const participant = await student(courseId)
    const input = {
      id,
      requestId: randomUUID(),
      instructions: 'Negotiate.',
      messages: [{ role: 'user', content: 'Hello' }],
    }
    vi.stubEnv('APP_ORIGIN_CHAT', 'https://chat.test')
    vi.stubEnv('APP_SECRET', 'synthetic-secret')
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const chat = vi.fn(async (_url: URL, _init: any) =>
      Response.json({ text: 'Good day.' })
    )
    vi.stubGlobal('fetch', chat)

    await expect(
      CourseArtifacts.replyInCourseArtifact(input, participant)
    ).rejects.toMatchObject(code('ARTIFACT_REPLY_NO_CHATBOT'))
    const chatbot = await prisma.chatbot.create({
      data: {
        name: 'Synthetic chatbot',
        status: 'PUBLISHED',
        courseId,
        ownerId: lecturer.user.sub,
      },
    })
    await expect(
      CourseArtifacts.replyInCourseArtifact(input, await student())
    ).rejects.toMatchObject(code('ARTIFACT_NOT_FOUND'))
    expect(chat).not.toHaveBeenCalled()

    await expect(
      CourseArtifacts.replyInCourseArtifact(input, participant)
    ).resolves.toBe('Good day.')
    const [url, init] = chat.mock.calls[0]!
    expect(String(url)).toBe(
      `https://chat.test/api/chatbots/${chatbot.id}/artifact-replies`
    )
    const claims = JSON.parse(
      Buffer.from(
        init.headers.authorization.split('.')[1],
        'base64url'
      ).toString()
    )
    expect(claims).toMatchObject({
      sub: participant.user.sub,
      scope: 'PWA_CHAT_EMBED_SESSION',
      chatbotId: chatbot.id,
      courseId,
    })
    expect(claims.exp - claims.iat).toBe(60)

    chat.mockResolvedValueOnce(Response.json({ code: 'busy' }, { status: 409 }))
    await expect(
      CourseArtifacts.replyInCourseArtifact(input, participant)
    ).rejects.toMatchObject(code('ARTIFACT_REPLY_BUSY'))
    chat.mockRejectedValueOnce(new Error('offline'))
    await expect(
      CourseArtifacts.replyInCourseArtifact(input, participant)
    ).rejects.toMatchObject(code('ARTIFACT_REPLY_UNAVAILABLE'))
  })
})
