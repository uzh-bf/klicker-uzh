import { exportPKCS8, generateKeyPair, jwtVerify } from 'jose'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import {
  createArtifactServiceClient,
  isArtifactServiceConfigured,
} from '../src/artifactService.js'

const COURSE = '6d9f1c0e-52d2-4f1c-9a6e-0b8a2b1f7a10'
const caller = {
  id: '0d8c3a52-6f27-4d5c-8c39-0a8f0c7d9d11',
  role: 'participant' as const,
  courseId: COURSE,
}

describe('artifact service client', () => {
  let env: NodeJS.ProcessEnv
  let publicKey: CryptoKey

  beforeAll(async () => {
    const pair = await generateKeyPair('ES256', { extractable: true })
    publicKey = pair.publicKey as CryptoKey
    env = {
      NODE_ENV: 'test',
      ARTIFACT_SERVICE_URL: 'http://artifacts.test/',
      ARTIFACT_SERVICE_AUDIENCE: 'https://artifacts.test/api',
      ARTIFACT_SERVICE_ISSUER: 'https://klicker.test',
      // secret stores keep the key on one line
      ARTIFACT_SERVICE_SIGNING_KEY: (
        await exportPKCS8(pair.privateKey)
      ).replaceAll('\n', '\\n'),
    }
  })

  const answer = (status: number, body: unknown) =>
    vi.fn<typeof fetch>(async () => Response.json(body, { status }))

  it('is off until every setting is present', () => {
    expect(isArtifactServiceConfigured(env)).toBe(true)
    for (const name of Object.keys(env).filter((key) => key !== 'NODE_ENV'))
      expect(isArtifactServiceConfigured({ ...env, [name]: '' })).toBe(false)
  })

  it('vouches for one user in one course for less than a minute', async () => {
    const fetch = answer(200, { url: 'https://artifacts.test/p/x' })
    await createArtifactServiceClient(caller, { env, fetch }).view('a/b')

    const [url, init] = fetch.mock.calls[0]!
    expect(url).toBe('http://artifacts.test/api/v1/deployments/a%2Fb/views')
    const token = new Headers(init!.headers).get('authorization')!.slice(7)
    const { payload, protectedHeader } = await jwtVerify(token, publicKey, {
      issuer: 'https://klicker.test',
      audience: 'https://artifacts.test/api',
      typ: 'klicker-assertion+jwt',
    })
    expect(protectedHeader.alg).toBe('ES256')
    expect(payload).toMatchObject({
      sub: caller.id,
      role: 'participant',
      course: { id: COURSE, role: 'participant' },
    })
    expect(payload.exp! - payload.iat!).toBeLessThanOrEqual(60)
  })

  it('passes on refusals that a user can act on', async () => {
    const fetch = answer(422, {
      error: { code: 'unchanged', message: 'Still the original.' },
    })
    await expect(
      createArtifactServiceClient(caller, { env, fetch }).remix('x')
    ).rejects.toMatchObject({
      code: 'unchanged',
      message: 'Still the original.',
    })
  })

  it.each([
    [
      'server error',
      answer(500, { error: { code: 'internal', message: 'x' } }),
    ],
    [
      'refused key',
      answer(401, { error: { code: 'unauthorized', message: 'x' } }),
    ],
    ['no JSON', vi.fn<typeof fetch>(async () => new Response('<html>'))],
    [
      'no connection',
      vi.fn<typeof fetch>(async () => {
        throw new TypeError('fetch failed')
      }),
    ],
  ])('reports %s as unavailable without details', async (_, fetch) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await expect(
      createArtifactServiceClient(caller, { env, fetch }).get('x')
    ).rejects.toMatchObject({ code: 'unavailable' })
  })
})
