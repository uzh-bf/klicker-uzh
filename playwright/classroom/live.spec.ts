import { writeFile } from 'node:fs/promises'
import { setTimeout as readQuestion } from 'node:timers/promises'
import { execFile } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { randomUUID } from 'node:crypto'
import type { ElementInstance } from '@klicker-uzh/prisma/client'
import {
  expect,
  test,
  type Page,
  type APIRequestContext,
} from '@playwright/test'
import { ensureDatabaseViews, getPrisma } from '../global-setup.js'
import { setSessionCookieForUrl, signTestSession } from '../util/authSession.js'
import { PARTICIPANT_DATA_USE_DISCLOSURE_VERSION as version } from '../../packages/util/src/participantAccountDataUse.js'

// Keep all fixture writes and signed requests on the host launcher's local workspace.
const size = Number(process.env.CLASSROOM_SIZE ?? 30)
const thinkMs = Number(process.env.CLASSROOM_THINK_MS ?? 4000)
if (!Number.isInteger(thinkMs) || thinkMs < 0 || thinkMs > 30000)
  throw new Error('CLASSROOM_THINK_MS must be between 0 and 30000')
const backlog = process.env.CLASSROOM_WITHDRAWALS === '1'
const privatePoints = process.env.CLASSROOM_PRIVATE_POINTS === '1'
if (backlog && size < 200)
  throw new Error('Withdrawal overlap requires a class of at least 200')
const domain = process.env.COOKIE_DOMAIN
const manage = `https://manage.${domain}`
const pwa = `https://pwa.${domain}`
const endpoint = `https://response-api.${domain}/AddResponse`
if (
  !/^klicker\.[a-z0-9-]+\.localhost$/.test(domain ?? '') ||
  process.env.URL_STUDENT !== pwa ||
  process.env.URL_MANAGE !== manage ||
  new URL(process.env.DATABASE_URL!).hostname !== '127.0.0.1'
) {
  throw new Error('Use a linked, local Devrouter test workspace')
}
if (!Number.isInteger(size) || size < 4 || size > 600) {
  throw new Error('CLASSROOM_SIZE must be an integer from 4 to 600')
}

const practiceSize = Number(
  process.env.CLASSROOM_PRACTICE_SIZE ?? Math.min(size, 32)
)
if (!Number.isInteger(practiceSize) || practiceSize < 2 || practiceSize > size)
  throw new Error(
    'CLASSROOM_PRACTICE_SIZE must be between 2 and the class size'
  )
const stalledPolls = Number(process.env.CLASSROOM_STALLED_POLLS ?? 0)
if (!Number.isInteger(stalledPolls) || stalledPolls < 0 || stalledPolls > 3)
  throw new Error('CLASSROOM_STALLED_POLLS must be an integer from 0 to 3')

const student = (sub: string) => ({
  sub,
  role: 'PARTICIPANT' as const,
  scope: 'ACCOUNT_OWNER' as const,
  email: sub + '@example.invalid',
})

type Client = Awaited<ReturnType<typeof getPrisma>>

async function seed(db: Client, ownerId: string, ids: string[]) {
  const name = 'Classroom ' + ownerId.slice(0, 8)
  const now = new Date()
  await db.user.create({
    data: {
      id: ownerId,
      shortname: ownerId,
      email: ownerId + '@example.invalid',
      firstLogin: false,
      name,
      role: 'ADMIN',
      catalystInstitutional: true,
      catalystIndividual: true,
    },
  })
  const course = await db.course.create({
    data: {
      name,
      displayName: name,
      ownerId,
      isGamificationEnabled: true,
      authType: 'SSO',
      startDate: new Date(Date.now() - 86400000),
      endDate: new Date(Date.now() + 86400000),
      groupDeadlineDate: now,
      permissions: { create: { userId: ownerId, permissionLevel: 'OWNER' } },
    },
  })
  const courseId = course.id
  await db.participant.createMany({
    data: ids.map((id, i) => ({
      id,
      username: 's' + id.slice(0, 12),
      password: 'unused',
      researchConsent: !!(i & 1),
      learningAnalyticsConsent: !!(i & 2),
      researchConsentChoiceAt: now,
      learningAnalyticsChoiceAt: now,
      researchConsentDisclosureVersion: version,
      learningAnalyticsDisclosureVersion: version,
      dataUseAcknowledgedAt: now,
      dataUseAcknowledgedVersion: version,
      dataUseRevision: backlog && !(i & 2) ? 2 : 1,
    })),
  })
  await db.participantDataUseEvent.createMany({
    data: ids.map((participantId, i) => ({
      participantId,
      revision: 1,
      acknowledged: true,
      disclosureVersion: version,
      researchConsent: !!(i & 1),
      learningAnalyticsConsent: backlog || !!(i & 2),
    })),
  })
  if (backlog)
    await db.participantDataUseEvent.createMany({
      data: ids.flatMap((participantId, i) =>
        i & 2
          ? []
          : [
              {
                participantId,
                revision: 2,
                acknowledged: true,
                disclosureVersion: version,
                researchConsent: !!(i & 1),
                learningAnalyticsConsent: false,
              },
            ]
      ),
    })
  await db.participation.createMany({
    data: ids.map((participantId, i) => ({
      courseId,
      participantId,
      isActive: i % 5 !== 1,
    })),
  })
  const quiz = await db.liveQuiz.create({
    data: {
      name,
      displayName: name,
      ownerId,
      courseId,
      isGamificationEnabled: true,
      permissions: { create: { userId: ownerId, permissionLevel: 'OWNER' } },
      blocks: { create: [{ order: 0 }, { order: 1 }] },
    },
    include: { blocks: { orderBy: { order: 'asc' } } },
  })
  const instances = []
  for (const block of quiz.blocks) {
    const content = 'Select an option ' + block.order
    const options = {
      hasSampleSolution: true,
      displayMode: 'LIST' as const,
      choices: [
        { ix: 0, value: 'A', correct: true },
        { ix: 1, value: 'B', correct: false },
      ],
    }
    const element = await db.element.create({
      data: { ownerId, type: 'SC', name: content, content, options },
    })
    instances.push(
      await db.elementInstance.create({
        data: {
          ownerId,
          elementId: element.id,
          elementBlockId: block.id,
          order: 0,
          type: 'LIVE_QUIZ',
          elementType: 'SC',
          options: { basePoints: true, pointsMultiplier: 1 },
          elementData: {
            ...element,
            elementId: element.id,
            id: String(element.id),
            type: 'SC',
            options,
          },
          results: { choices: {}, total: 0 },
          anonymousResults: { choices: {}, total: 0 },
        },
      })
    )
  }
  return { courseId, quiz, instances }
}

async function startSweep(
  db: Client,
  ids: string[],
  courseId: string,
  ownerId: string,
  phase: number,
  sweeps: Promise<boolean>[]
) {
  if (!backlog) return async () => 0
  // Use disjoint slices of the students who declined analytics for the
  // two answer bursts, two block closures and the quiz finish.
  const members = ids
    .filter((_, i) => !(i & 2))
    .filter((_, i) => i % 5 === phase)
  const where = { participantId: { in: members } }
  await db.participantCourseAnalytics.createMany({
    data: members.map((participantId) => ({
      participantId,
      courseId,
      activeWeeks: 1,
      activeDaysPerWeek: 1,
      meanElementsPerDay: 1,
      activityLevel: 'LOW',
    })),
  })
  await db.participantAnalyticsWithdrawal.createMany({
    data: members.map((participantId) => ({
      participantId,
      withdrawalRevision: 2,
    })),
  })
  const done = promisify(execFile)(
    'devrouter',
    [
      'exec',
      fileURLToPath(new URL('../../', import.meta.url)),
      '--',
      'pnpm',
      '--filter',
      '@klicker-uzh/graphql',
      'exec',
      'tsx',
      '../../playwright/classroom/withdrawals.ts',
      courseId,
      ownerId,
    ],
    { timeout: 60_000 }
  ).then(
    () => true,
    () => false
  )
  sweeps.push(done)
  const progress = () =>
    db.participantAnalyticsWithdrawal.count({
      where: { ...where, completedAt: { not: null } },
    })
  let initial = 0
  await expect
    .poll(
      async () => {
        initial = await progress()
        return initial
      },
      { timeout: 30_000, intervals: [10, 15, 20] }
    )
    .toBeGreaterThan(0)
  expect(initial).toBeLessThan(members.length)
  return async () => {
    const during = (await progress()) - initial
    expect(await done).toBe(true)
    expect(await progress()).toBe(members.length)
    expect(await db.participantCourseAnalytics.count({ where })).toBe(0)
    expect(during).toBeGreaterThan(0)
    return during
  }
}

async function checkPractice(
  db: Client,
  pupil: Page,
  request: APIRequestContext,
  courseId: string,
  ownerId: string,
  tokens: string[],
  live: ElementInstance
) {
  const practice = await db.practiceQuiz.create({
    data: {
      courseId,
      ownerId,
      status: 'PUBLISHED',
      orderType: 'SEQUENTIAL',
      isGamificationEnabled: true,
      name: 'Class practice',
      displayName: 'Class practice',
      stacks: { create: { order: 0, type: 'PRACTICE_QUIZ', courseId } },
    },
    include: { stacks: true },
  })
  const instance = await db.elementInstance.create({
    data: {
      ownerId,
      elementId: live.elementId,
      elementStackId: practice.stacks[0].id,
      order: 0,
      type: 'PRACTICE_QUIZ',
      elementType: 'SC',
      options: { resetTimeDays: 1, basePoints: true, pointsMultiplier: 1 },
      elementData: live.elementData,
      instanceStatistics: { create: {} },
      results: { choices: {}, total: 0 },
      anonymousResults: { choices: {}, total: 0 },
    },
  })
  await pupil.goto(
    pwa + '/course/' + courseId + '/practiceQuizzes/' + practice.id
  )
  await pupil.getByTestId('start-practice-quiz').click()
  await pupil.getByTestId('sc-0-answer-option-0').click()
  const example = pupil.waitForResponse(
    (r) =>
      r.url().includes('graphql') &&
      r.request().method() === 'POST' &&
      !!r.request().postData()?.includes('"stackAnswerTime"'),
    { timeout: 15000 }
  )
  await pupil.getByTestId('student-stack-submit').click()
  const accepted = await example
  expect((await accepted.json()).data?.respondToElementStack).toBeTruthy()
  const data = accepted.request().postDataJSON()
  expect(data.variables.stackId).toBe(practice.stacks[0].id)
  const url = accepted.url()
  expect([pwa, `https://api.${domain}`]).toContain(new URL(url).origin)
  const count = practiceSize
  const start = performance.now()
  const results = await Promise.all(
    tokens.slice(1, count).map(async (token) => {
      const reply = await request
        .post(url, {
          data,
          headers: {
            cookie: 'participant_token=' + token,
            origin: pwa,
            'x-graphql-yoga-csrf': '1',
          },
          maxRedirects: 0,
        })
        .catch(() => null)
      return (
        reply?.ok() &&
        Boolean(
          (await reply.json().catch(() => null))?.data?.respondToElementStack
        )
      )
    })
  )
  const elapsed = performance.now() - start
  const saved = await db.questionResponse.count({
    where: { elementInstanceId: instance.id, trialsCount: 1 },
  })
  const aggregate = await db.elementInstance.findUniqueOrThrow({
    where: { id: instance.id },
    include: { instanceStatistics: true },
  })
  const unique = aggregate.instanceStatistics?.uniqueParticipantCount
  console.log(
    'PRACTICE',
    JSON.stringify({
      count,
      elapsed,
      saved,
      unique,
      failed: results.filter((ok) => !ok).length,
    })
  )
  expect(results.every(Boolean)).toBeTruthy()
  expect(saved).toBe(count)
  expect(unique).toBe(count)
  return { count, elapsed, saved, unique }
}

async function submitBurst(
  request: APIRequestContext,
  tokens: string[],
  example: Record<string, unknown>
) {
  const failures: Record<string, number> = {}
  const latencies: number[] = []
  let cursor = 0
  await Promise.all(
    Array.from({ length: Math.min(40, size - 1) }, async () => {
      while (cursor < size - 1) {
        const i = cursor++
        const token = tokens[i + 1]
        const time = performance.now()
        const result = await request
          .post(endpoint, {
            headers: { cookie: 'participant_token=' + token, origin: pwa },
            maxRedirects: 0,
            data: {
              ...example,
              response: {
                choices: [
                  { ix: 0, selected: i % 4 !== 0 },
                  { ix: 1, selected: i % 4 === 0 },
                ],
              },
            },
          })
          .catch(() => null)
        const duration = performance.now() - time
        if (
          result?.status() === 200 &&
          (await result.json().catch(() => null))?.status === 'ok'
        ) {
          latencies.push(duration)
        } else {
          // Collect every failure without printing cookies or retrying a vote.
          const reason =
            result?.status() === 200
              ? 'invalid response'
              : String(result?.status() ?? 'transport')
          failures[reason] = (failures[reason] ?? 0) + 1
        }
        await result?.dispose()
      }
    })
  )
  return { failures, latencies }
}

async function checkPublicBoard(pupil: Page, ids: string[]) {
  const board = pupil.waitForResponse(
    async (r) =>
      r.url().includes('graphql') &&
      Array.isArray(
        (await r.json().catch(() => null))?.data?.liveQuizLeaderboard
      ),
    { timeout: 15000 }
  )
  await pupil.reload()
  const rows = (await (await board).json()).data.liveQuizLeaderboard
  expect(rows).toHaveLength(ids.filter((_, i) => i % 5 !== 1).length)
  expect(
    new Set(rows.map((row: { participantId: string }) => row.participantId))
  ).toEqual(new Set(ids.filter((_, i) => i % 5 !== 1)))
}

async function checkScores(
  db: Client,
  courseId: string,
  quizId: string,
  ids: string[],
  timing: number,
  completedDuringFinish: number
) {
  const balances = await db.leaderboardEntry.findMany({
    where: { courseId, type: 'COURSE' },
  })
  const expectedIds = ids.filter((_, i) => privatePoints || i % 5 !== 1)
  const sessions = await db.leaderboardEntry.findMany({
    where: { liveQuizId: quizId, type: 'SESSION' },
  })
  const timelines = await db.timelineEntry.findMany({
    where: { courseId, type: 'DAILY' },
    include: { participation: { select: { participantId: true } } },
  })
  const members = await db.participant.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      xp: true,
      researchConsent: true,
      learningAnalyticsConsent: true,
    },
  })
  console.log(
    'END',
    JSON.stringify({
      size,
      completedDuringFinish,
      finish: timing,
      balances: balances.length,
      sessions: sessions.length,
      timelines: timelines.length,
    })
  )
  expect(new Set(balances.map((row) => row.participantId))).toEqual(
    new Set(expectedIds)
  )
  expect(new Set(sessions.map((row) => row.participantId))).toEqual(
    new Set(expectedIds)
  )
  expect(timelines).toHaveLength(size)
  const xp = new Map(members.map((p) => [p.id, p.xp]))
  const points = new Map(balances.map((r) => [r.participantId, r.score]))
  for (const entry of timelines) {
    const id = entry.participation.participantId
    expect(entry.collectedXp).toBe(xp.get(id))
    expect(entry.collectedPoints).toBe(points.get(id) ?? 0)
  }
  expect(balances.every((row) => row.score > 0)).toBe(true)
  expect(sessions.every((row) => row.score > 0)).toBe(true)
  expect(
    new Map(
      members.map((p) => [
        p.id,
        [p.researchConsent, p.learningAnalyticsConsent],
      ])
    )
  ).toEqual(new Map(ids.map((id, i) => [id, [!!(i & 1), !!(i & 2)]])))
}

async function cockpitCount(page: Page, index: number) {
  // Only previously closed blocks and the current block have a full tally.
  await expect(page.getByText('- ' + size, { exact: true })).toHaveCount(
    index + 1,
    { timeout: 45_000 }
  )
}

test('lecturer runs two blocks with a concurrent class', async ({
  page,
  browser,
  request,
}, testInfo) => {
  const db = await getPrisma()
  await ensureDatabaseViews()
  const ownerId = randomUUID()
  const ids = Array.from({ length: size }, () => randomUUID())
  const sweeps: Promise<boolean>[] = []
  const pupil = await browser.newPage({ ignoreHTTPSErrors: true })
  try {
    const { courseId, quiz, instances } = await seed(db, ownerId, ids)
    await setSessionCookieForUrl({
      context: page.context(),
      targetUrl: manage,
      tokenData: {
        sub: ownerId,
        role: 'ADMIN',
        scope: 'ACCOUNT_OWNER',
        email: ownerId + '@example.invalid',
        catalystIndividual: true,
        catalystInstitutional: true,
      },
    })
    await setSessionCookieForUrl({
      context: pupil.context(),
      cookieName: 'participant_token',
      targetUrl: pwa,
      tokenData: student(ids[0]),
    })
    const metrics: Record<string, number>[] = []
    const tokens = await Promise.all(
      ids.map((id) => signTestSession(student(id)))
    )
    expect(
      await db.userActivities.count({ where: { id: quiz.id, userId: ownerId } })
    ).toBe(1)
    await page.goto(manage + '/activities')
    await page.getByTestId('activities-search-input').fill(quiz.name)
    await page.getByTestId('activities-search-input').press('Enter')
    await page.getByTestId('start-live-quiz-' + quiz.name).click()
    // Persisted queries use GET in production builds. Record counts only.
    const polls: { at: number; counts: number[] }[] = []
    page.on('response', async (response) => {
      if (
        !response.url().includes('graphql') ||
        !['GET', 'POST'].includes(response.request().method())
      )
        return
      const body = await response.json().catch(() => null)
      const update = body?.data?.cockpitQuiz
      if (update?.id === quiz.id && update.blocks)
        polls.push({
          at: performance.now(),
          counts: update.blocks.map(
            (b: { numOfParticipants: number }) => b.numOfParticipants
          ),
        })
    })
    let stalled = 0
    let firstStall = 0
    const next = page.getByTestId('next-block-timeline')
    await expect(next).toBeVisible()
    let subscribed = false
    pupil.on('websocket', (socket) =>
      socket.on('framesent', ({ payload }) => {
        if (String(payload).includes('RunningLiveQuizUpdated'))
          subscribed = true
      })
    )
    await pupil.goto(pwa + '/session/' + quiz.id)
    await expect.poll(() => subscribed).toBe(true)
    for (const [index, block] of quiz.blocks.entries()) {
      const instance = instances[index]
      const start = performance.now()
      await next.click()
      await expect(
        pupil.getByTestId('instance-question-content')
      ).toContainText(instance.elementData.content)
      const opened = performance.now()
      // Model reading time before the first vote, outside the latency measurements.
      await readQuestion(thinkMs)
      await pupil.getByTestId('sc-0-answer-option-0').click()
      const vote = pupil.waitForResponse(
        (r) => r.url() === endpoint && r.request().method() === 'POST'
      )
      await pupil.getByTestId('student-submit-answer').click()
      const accepted = await vote
      expect(accepted.status()).toBe(200)
      expect((await accepted.json()).status).toBe('ok')
      const example = accepted.request().postDataJSON()
      expect(String(example.instanceId)).toBe(String(instance.id))
      if (index === 0 && stalledPolls) {
        // Let the browser's first vote reach the screen, then hold only
        // persisted lecturer reads. The client must cancel them to recover.
        await expect.poll(() => polls.at(-1)?.counts[0]).toBe(1)
        await page.route(
          (url) =>
            url.origin === `https://api.${domain}` &&
            url.searchParams.get('operationName') === 'GetCockpitQuiz',
          (route) => {
            if (route.request().method() !== 'GET' || stalled >= stalledPolls)
              return route.continue()
            if (!stalled) firstStall = performance.now()
            stalled++
          }
        )
        await expect.poll(() => stalled).toBeGreaterThan(0)
      }
      const sweep = await startSweep(db, ids, courseId, ownerId, index, sweeps)
      const submit = performance.now()
      const { failures, latencies } = await submitBurst(
        request,
        tokens,
        example
      )
      const ack = performance.now()
      const completedDuringBurst = await sweep()
      expect(failures, 'Answer submission failures by HTTP status').toEqual({})
      expect(latencies).toHaveLength(size - 1)
      await cockpitCount(page, index).catch((error) => {
        console.log(
          'COCKPIT',
          JSON.stringify({
            index,
            accepted: latencies.length + 1,
            polls: polls.length,
            last: polls.slice(-4).map(({ at, counts }) => ({
              ageMs: Math.round(performance.now() - at),
              counts,
            })),
          })
        )
        throw error
      })
      const counted = performance.now()
      if (index === 0 && stalledPolls) expect(stalled).toBe(stalledPolls)
      const checkClose = await startSweep(
        db,
        ids,
        courseId,
        ownerId,
        2 + index,
        sweeps
      )
      const startedClose = performance.now()
      const close = page.waitForResponse(
        async (r) =>
          r.url().includes('graphql') &&
          (await r.json().catch(() => null))?.data?.deactivateLiveQuizBlock ===
            true
      )
      await next.click()
      await close
      await expect
        .poll(
          async () =>
            (
              await db.elementBlock.findUniqueOrThrow({
                where: { id: block.id },
              })
            ).status
        )
        .toBe('EXECUTED')
      const closed = performance.now()
      const completedDuringClose = await checkClose()
      const saved = await db.elementInstance.findUniqueOrThrow({
        where: { id: instance.id },
      })
      expect(saved.anonymousResults).toMatchObject({
        total: size,
        choices: {
          '0': size - Math.ceil((size - 1) / 4),
          '1': Math.ceil((size - 1) / 4),
        },
      })
      latencies.sort((a, b) => a - b)
      const result = {
        index,
        size,
        thinkMs,
        completedDuringBurst,
        completedDuringClose,
        open: opened - start,
        ack: ack - submit,
        p95: latencies[Math.ceil(latencies.length * 0.95) - 1],
        throughput: (latencies.length * 1000) / (ack - submit),
        counted: counted - submit,
        ...(index === 0 && stalledPolls
          ? { stalledPolls, recoveryMs: counted - firstStall }
          : {}),
        closed: closed - startedClose,
      }
      metrics.push(result)
      console.log('BLOCK', JSON.stringify(result))
    }
    await checkPublicBoard(pupil, ids)
    const sweep = await startSweep(db, ids, courseId, ownerId, 4, sweeps)
    const finish = performance.now()
    await next.click()
    await expect(page).toHaveURL(/\/activities/)
    const ended = await db.liveQuiz.findUniqueOrThrow({
      where: { id: quiz.id },
    })
    expect(ended.status).toBe('ENDED')
    const finishedAt = performance.now()
    const completedDuringFinish = await sweep()
    const timing = finishedAt - finish
    await checkScores(db, courseId, quiz.id, ids, timing, completedDuringFinish)
    const practice = await checkPractice(
      db,
      pupil,
      request,
      courseId,
      ownerId,
      tokens,
      instances[0]
    )
    const path = testInfo.outputPath('classroom.json')
    await writeFile(
      path,
      JSON.stringify(
        {
          size,
          privatePoints,
          thinkMs,
          backlog,
          completedDuringFinish,
          blocks: metrics,
          finish: timing,
          practice,
        },
        null,
        2
      )
    )
    await testInfo.attach('classroom', {
      path,
      contentType: 'application/json',
    })
  } catch (e) {
    await page
      .screenshot({ path: testInfo.outputPath('lecturer.png') })
      .catch(() => {})
    await pupil
      .screenshot({ path: testInfo.outputPath('student.png') })
      .catch(() => {})
    throw e
  } finally {
    await Promise.all(sweeps)
    await pupil.close()
    await db.participant.deleteMany({ where: { id: { in: ids } } })
    await db.user.deleteMany({ where: { id: ownerId } })
  }
})
