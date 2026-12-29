import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getNextBaseConfig,
  getNextPWAConfig,
} from '../packages/next-config/index.js'

test('isolated builds freeze endpoint mode, disable offline caching and remove remote optimization', (t) => {
  const original = process.env.KLICKER_ENDPOINT_MODE
  t.after(() => {
    if (original === undefined) delete process.env.KLICKER_ENDPOINT_MODE
    else process.env.KLICKER_ENDPOINT_MODE = original
  })
  const options = {
    NODE_ENV: 'production',
    BLOB_STORAGE_ACCOUNT_URL: 'https://storage.example.test',
  }
  process.env.KLICKER_ENDPOINT_MODE = 'isolated-v1'
  const deployed = getNextBaseConfig(options)
  assert.equal(deployed.env.KLICKER_ENDPOINT_MODE, 'isolated-v1')
  assert.equal(deployed.images.unoptimized, true)
  assert.deepEqual(deployed.images.remotePatterns, [])
  assert.equal(getNextPWAConfig(options).disable, true)
  delete process.env.KLICKER_ENDPOINT_MODE
  const normal = getNextBaseConfig(options)
  assert.notEqual(normal.images.unoptimized, true)
  assert.ok(
    normal.images.remotePatterns.some(
      (p) => p.hostname === 'storage.example.test'
    )
  )
  assert.equal(getNextPWAConfig(options).disable, false)
})

test('Pages Router builds exclude development validators without disabling checks', () => {
  for (const NODE_ENV of ['production', 'test']) {
    const config = getNextBaseConfig({
      buildTsconfigPath: 'tsconfig.check.json',
      NODE_ENV,
    })
    assert.equal(config.typescript.tsconfigPath, 'tsconfig.check.json')
    assert.notEqual(config.typescript.ignoreBuildErrors, true)
  }
})

test('development and App Router keep the default TypeScript config', () => {
  assert.equal(
    getNextBaseConfig({
      buildTsconfigPath: 'tsconfig.check.json',
      NODE_ENV: 'development',
    }).typescript,
    undefined
  )
  assert.equal(
    getNextBaseConfig({ pagesRouterOnly: true, NODE_ENV: 'production' })
      .typescript,
    undefined
  )
  assert.equal(
    getNextBaseConfig({ NODE_ENV: 'production' }).typescript,
    undefined
  )
})
