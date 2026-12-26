// Starts the mock Edu-ID, the built auth app and the built lecturer MCP server
// against the disposable test database, and stops them after the run.

import { type ChildProcess, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { closeSync, mkdirSync, openSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { prisma } from '@klicker-uzh/prisma'
import { exportJWK, generateKeyPair } from 'jose'
import {
  AUTH_ORIGIN,
  AUTH_PORT,
  BIFROST_CLIENT_ID,
  BIFROST_ORIGIN,
  EDUID_CLIENT_ID,
  EDUID_ISSUER,
  EXCHANGE_CLIENT_ID,
  ISSUER,
  LECTURER_B,
  MCP_PORT,
  MCP_PUBLIC_PORT,
  MCP_URL,
  type RunSecrets,
  shareSecrets,
} from './environment.js'
import { startMockEduId } from './mockEduId.js'

const directory = fileURLToPath(new URL('.', import.meta.url))
const repository = resolve(directory, '..', '..')
const logDirectory = resolve(directory, '..', 'test-results', 'mcp-oauth-logs')

function assertDisposableDatabase() {
  const url = URL.parse(process.env.DATABASE_URL ?? '')
  if (
    url?.pathname !== '/klicker_test' ||
    url.username !== 'klicker_test' ||
    !['localhost', '127.0.0.1'].includes(url.hostname)
  ) {
    throw new Error(
      'DATABASE_URL must name the local disposable klicker_test database'
    )
  }
}

async function linkLecturerB() {
  const { userId, eduIdSub, courseId, courseName } = LECTURER_B
  const account = { provider: 'eduid', providerAccountId: eduIdSub }
  await prisma.account.upsert({
    where: { provider_providerAccountId: account },
    create: { ...account, type: 'oauth', userId },
    update: { userId },
  })
  await prisma.course.deleteMany({ where: { id: courseId } })
  const start = new Date()
  const end = new Date(start.getTime() + 90 * 24 * 60 * 60 * 1000)
  await prisma.course.create({
    data: {
      id: courseId,
      name: courseName,
      displayName: courseName,
      startDate: start,
      endDate: end,
      groupDeadlineDate: end,
      pinCode: 912_345_678,
      ownerId: userId,
      permissions: { create: { permissionLevel: 'OWNER', userId } },
    },
  })
}

async function assertPortFree(url: string) {
  const answered = await fetch(url).then(
    () => true,
    () => false
  )
  if (answered) throw new Error(`Something already answers on ${url}`)
}

function start(
  name: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv
) {
  const log = openSync(resolve(logDirectory, `${name}.log`), 'w')
  const child = spawn(process.execPath, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: ['ignore', log, log],
  })
  closeSync(log)
  return child
}

async function waitUntilReady(name: string, child: ChildProcess, url: string) {
  const deadline = Date.now() + 60_000
  while (Date.now() < deadline && child.exitCode === null) {
    const response = await fetch(url).catch(() => null)
    if (response?.ok) return
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  const log = readFileSync(resolve(logDirectory, `${name}.log`), 'utf8')
  throw new Error(`${name} did not become ready:\n${log.slice(-4000)}`)
}

async function stop(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null) return
  await new Promise<void>((resolve) => {
    child.once('exit', () => resolve())
    child.kill('SIGTERM')
  })
}

export default async function globalSetup() {
  assertDisposableDatabase()
  mkdirSync(logDirectory, { recursive: true })

  const authMetadata = `${AUTH_ORIGIN}/.well-known/oauth-authorization-server/api/oauth`
  const mcpHealth = `http://localhost:${MCP_PUBLIC_PORT}/healthz`
  await Promise.all([authMetadata, mcpHealth].map(assertPortFree))
  await linkLecturerB()

  const { privateKey } = await generateKeyPair('ES256', { extractable: true })
  const randomSecret = () => randomBytes(32).toString('hex')
  const secrets: RunSecrets = {
    app: randomSecret(),
    bifrost: randomSecret(),
    cookies: randomSecret(),
    eduId: randomSecret(),
    exchange: randomSecret(),
    signingJwk: JSON.stringify({
      ...(await exportJWK(privateKey)),
      alg: 'ES256',
      kid: 'mcp-e2e',
    }),
  }
  shareSecrets(secrets)

  const children: ChildProcess[] = []
  const eduId = await startMockEduId(secrets.eduId)
  const teardown = async () => {
    await Promise.all(children.map(stop))
    eduId.closeAllConnections()
    await new Promise((resolve) => eduId.close(resolve))
    await prisma.$disconnect()
  }

  try {
    const shared = { APP_ORIGIN_AUTH: AUTH_ORIGIN, APP_SECRET: secrets.app }
    const documents = pathToFileURL(
      resolve(directory, 'clientDocuments.mjs')
    ).href
    const auth = start(
      'auth',
      [
        resolve(repository, 'util', 'playwright-next-runtime.mjs'),
        'start',
        String(AUTH_PORT),
      ],
      resolve(repository, 'apps', 'auth'),
      {
        ...shared,
        NEXTAUTH_URL: AUTH_ORIGIN,
        AUTH_LECTURER_ALLOWED_HOSTS: new URL(AUTH_ORIGIN).host,
        NODE_OPTIONS: `--import=${documents}`,
        EDUID_WELL_KNOWN: `${EDUID_ISSUER}/.well-known/openid-configuration`,
        EDUID_CLIENT_ID: EDUID_CLIENT_ID,
        EDUID_CLIENT_SECRET: secrets.eduId,
        OAUTH_SERVER_ENABLED: 'true',
        OAUTH_ISSUER: ISSUER,
        OAUTH_MCP_LECTURER_RESOURCE: MCP_URL,
        OAUTH_SIGNING_JWK: secrets.signingJwk,
        OAUTH_CLIENT_METADATA_HOSTS: 'claude.ai',
        OAUTH_STATIC_CLIENTS: JSON.stringify([
          {
            client_id: BIFROST_CLIENT_ID,
            client_name: 'Bifrost',
            client_secret: secrets.bifrost,
            redirect_uris: [`${BIFROST_ORIGIN}/api/oauth/callback`],
            token_endpoint_auth_method: 'client_secret_post',
          },
        ]),
        OAUTH_COOKIE_KEYS: secrets.cookies,
        OAUTH_MCP_LECTURER_CLIENT_ID: EXCHANGE_CLIENT_ID,
        OAUTH_MCP_LECTURER_CLIENT_SECRET: secrets.exchange,
      }
    )
    const mcp = start(
      'mcp-lecturer',
      [resolve(repository, 'apps', 'mcp-lecturer', 'dist', 'index.js')],
      repository,
      {
        ...shared,
        MCP_LECTURER_PORT: String(MCP_PORT),
        MCP_LECTURER_PUBLIC_PORT: String(MCP_PUBLIC_PORT),
        MCP_LECTURER_OAUTH_ISSUER: ISSUER,
        MCP_LECTURER_OAUTH_RESOURCE: MCP_URL,
      }
    )
    children.push(auth, mcp)
    await Promise.all([
      waitUntilReady('auth', auth, authMetadata),
      waitUntilReady('mcp-lecturer', mcp, mcpHealth),
    ])
  } catch (error) {
    await teardown()
    throw error
  }
  return teardown
}
