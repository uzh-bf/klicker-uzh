import {
  CourseAuthType,
  ElementBlockStatus,
  ElementInstanceType,
  ElementType,
  PermissionLevel,
  PublicationStatus,
} from '@klicker-uzh/prisma/client'
import type {
  ChoicesElementData,
  ElementInstanceOptions,
  ElementInstanceResults,
} from '@klicker-uzh/types'
import { spawn, type ChildProcess } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { getPrisma } from '../global-setup.js'
import { PARTICIPANT_IDS, USER_ID_TEST } from './constants.js'

// The suite runs the response API and its worker in regular mode only. Secret
// ballots need the assessment deployment of both, so this starts the same
// builds a second time in assessment mode on ports of their own.
const ASSESSMENT_RESPONSE_API_PORT = 7079
const ASSESSMENT_WORKER_HEALTH_PORT = 8013
export const ASSESSMENT_RESPONSE_URL = `http://127.0.0.1:${ASSESSMENT_RESPONSE_API_PORT}/AddResponse`

const ASSESSMENT_SERVICES = [
  {
    app: 'response-api',
    env: { PORT: String(ASSESSMENT_RESPONSE_API_PORT) },
    healthUrl: `http://127.0.0.1:${ASSESSMENT_RESPONSE_API_PORT}/healthz`,
  },
  {
    app: 'hatchet-worker-response-processor',
    env: {
      HATCHET_WORKER_NAME: 'playwright-assessment-response-processor',
      HATCHET_WORKER_HEALTH_PORT: String(ASSESSMENT_WORKER_HEALTH_PORT),
    },
    healthUrl: `http://127.0.0.1:${ASSESSMENT_WORKER_HEALTH_PORT}/readyz`,
  },
]

export async function startAssessmentServices(): Promise<() => Promise<void>> {
  const children: ChildProcess[] = []
  const stop = async () => {
    await Promise.all(
      children.map(
        (child) =>
          new Promise<void>((resolve) => {
            if (child.exitCode !== null || child.signalCode !== null) {
              return resolve()
            }
            child.once('exit', () => resolve())
            child.kill('SIGKILL')
          })
      )
    )
  }

  try {
    for (const { app, env } of ASSESSMENT_SERVICES) {
      children.push(
        spawn(process.execPath, ['--env-file=.env', 'dist/index.js'], {
          cwd: fileURLToPath(new URL(`../../apps/${app}`, import.meta.url)),
          env: { ...process.env, ...env, ASSESSMENT_MODE: 'true' },
          stdio: ['ignore', 'ignore', 'inherit'],
        })
      )
    }
    await Promise.all(
      ASSESSMENT_SERVICES.map(({ app, healthUrl }, ix) =>
        waitUntilHealthy(app, healthUrl, children[ix]!)
      )
    )
  } catch (error) {
    await stop()
    throw error
  }
  return stop
}

async function waitUntilHealthy(app: string, url: string, child: ChildProcess) {
  const deadline = Date.now() + 60_000
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`${app} in assessment mode exited early`)
    }
    const response = await fetch(url).catch(() => null)
    if (response?.ok) return
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error(`${app} in assessment mode did not become ready`)
}

// A started assessment quiz with one secret single-choice question. The first
// two seeded participants are on the course list, all others are not.
export async function seedSecretVote() {
  const prisma = await getPrisma()
  // the PIN is unique across all live quizzes
  const pinCode = randomUUID().slice(0, 6).toUpperCase()
  const quizName = `Secret vote ${randomUUID().slice(0, 8)}`
  const voters = PARTICIPANT_IDS.slice(0, 2)
  const ownerPermission = {
    create: { permissionLevel: PermissionLevel.OWNER, userId: USER_ID_TEST },
  }

  const course = await prisma.course.create({
    data: {
      name: 'Secret vote course',
      displayName: 'Secret vote course',
      isAssessmentEnabled: true,
      isGamificationEnabled: false,
      authType: CourseAuthType.SSO,
      startDate: new Date(Date.now() - 24 * 60 * 60 * 1000),
      endDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
      groupDeadlineDate: new Date(Date.now() + 24 * 60 * 60 * 1000),
      ownerId: USER_ID_TEST,
      permissions: ownerPermission,
      participations: {
        create: voters.map((participantId) => ({ participantId })),
      },
    },
  })

  const element = await prisma.element.create({
    data: {
      name: 'Secret vote question',
      content: 'Who should chair the committee?',
      type: ElementType.SC,
      status: 'READY',
      options: {
        hasSampleSolution: false,
        hasAnswerFeedbacks: false,
        displayMode: 'LIST',
        choices: ['Candidate A', 'Candidate B', 'Abstain'].map((value, ix) => ({
          ix,
          value,
        })),
      },
      ownerId: USER_ID_TEST,
      permissions: ownerPermission,
    },
  })
  const elementData = {
    id: `${element.id}-v${element.version}`,
    elementId: element.id,
    type: ElementType.SC,
    name: element.name,
    content: element.content,
    basePoints: element.basePoints,
    pointsMultiplier: element.pointsMultiplier,
    options: element.options,
  } as ChoicesElementData
  const initialResults: ElementInstanceResults = {
    choices: { '0': 0, '1': 0, '2': 0 },
    total: 0,
  }

  const quiz = await prisma.liveQuiz.create({
    data: {
      name: quizName,
      displayName: 'Secret vote quiz',
      status: PublicationStatus.PUBLISHED,
      startedAt: new Date(),
      isAssessmentEnabled: true,
      isSecretVote: true,
      isConfusionFeedbackEnabled: false,
      pinCode,
      ownerId: USER_ID_TEST,
      courseId: course.id,
      permissions: ownerPermission,
      blocks: {
        create: {
          order: 0,
          status: ElementBlockStatus.SCHEDULED,
          elements: {
            create: {
              type: ElementInstanceType.LIVE_QUIZ,
              elementId: element.id,
              elementType: ElementType.SC,
              order: 0,
              options: {
                basePoints: false,
                pointsMultiplier: 1,
              } satisfies ElementInstanceOptions,
              elementData,
              results: initialResults,
              anonymousResults: initialResults,
              ownerId: USER_ID_TEST,
            },
          },
        },
      },
    },
    include: { blocks: { include: { elements: true } } },
  })

  return {
    quizId: quiz.id,
    quizName,
    pinCode,
    instanceId: quiz.blocks[0]!.elements[0]!.id,
    voters,
    outsider: PARTICIPANT_IDS[2]!,
  }
}

export async function isSecretVote(quizName: string) {
  const prisma = await getPrisma()
  const quiz = await prisma.liveQuiz.findFirstOrThrow({
    where: { name: quizName },
  })
  return quiz.isSecretVote
}

// Everything PostgreSQL holds about the round once it is finalised.
export async function readSecretVoteRecords(instanceId: number) {
  const prisma = await getPrisma()
  const where = { instanceId }
  const [instance, rounds, participations, openBallots, responses] =
    await Promise.all([
      prisma.elementInstance.findUniqueOrThrow({ where: { id: instanceId } }),
      prisma.secretVoteRound.findMany({ where }),
      prisma.secretVoteParticipation.findMany({ where }),
      prisma.secretBallot.count({ where }),
      prisma.liveQuizResponse.count({ where }),
    ])
  return {
    results: instance.results,
    rounds,
    participations,
    openBallots,
    responses,
  }
}
