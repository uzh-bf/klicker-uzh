import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { usePersistedOperations } from '@graphql-yoga/plugin-persisted-operations'
import { buildSchema } from 'graphql'
import { createYoga } from 'graphql-yoga'
import {
  captureNativeOperations,
  mergeRetainedOperations,
  operationSetDigest,
} from '../../../packages/graphql/scripts/retainNativeOperations.js'

const CURRENT_QUERY = 'query Current { current }'
const RETAINED_QUERY = 'query Retained { retained }'
const INVALID_SCHEMA_QUERY = 'query Invalid { missing }'
const CURRENT_HASH = sha256(CURRENT_QUERY)
const RETAINED_HASH = sha256(RETAINED_QUERY)
const CURRENT_CLIENT = { Current: CURRENT_HASH }
const CURRENT_SERVER = { [CURRENT_HASH]: CURRENT_QUERY }
const RETAINED_CLIENT = { Retained: RETAINED_HASH }
const RETAINED_SERVER = { [RETAINED_HASH]: RETAINED_QUERY }
const SYNTHETIC_SCHEMA = `
  type Query {
    current: String!
    retained: String!
  }
`

interface ReleaseManifest {
  schemaVersion: number
  sourceRevision: string
  bundleId: string
  version: string
  build: string
  assetTreeSha256: string
  operationSetSha256: string
  client: Record<string, string>
  server: Record<string, string>
}

interface ReleaseIndexEntry {
  file: string
  uploadedAt: string | null
  expiresAt: string | null
}

interface ReleaseSpec {
  version?: string
  build?: string
  client?: Record<string, string>
  server?: Record<string, string>
  manifestOverrides?: Partial<ReleaseManifest>
  indexOverrides?: Partial<ReleaseIndexEntry>
}

function sha256(value: string) {
  return createHash('sha256').update(value).digest('hex')
}

function createSchema() {
  const schema = buildSchema(SYNTHETIC_SCHEMA)
  const query = schema.getQueryType()
  assert.ok(query)
  query.getFields().current.resolve = () => 'current-result'
  query.getFields().retained.resolve = () => 'retained-result'
  return schema
}

function createManifest({
  version = '1.2.3',
  build = '7',
  client = RETAINED_CLIENT,
  server = RETAINED_SERVER,
  manifestOverrides = {},
}: ReleaseSpec = {}): ReleaseManifest {
  return {
    schemaVersion: 1,
    sourceRevision: 'a'.repeat(40),
    bundleId: 'ch.uzh.klicker.control',
    version,
    build,
    assetTreeSha256: 'b'.repeat(64),
    operationSetSha256: operationSetDigest(client, server),
    client,
    server,
    ...manifestOverrides,
  }
}

function createRetainedFixture(specs: ReleaseSpec[] = [{}]) {
  const root = mkdtempSync(join(tmpdir(), 'retained-operations-'))
  const directory = join(root, 'retained-operations')
  mkdirSync(directory)

  const releases = specs.map((spec) => {
    const manifest = createManifest(spec)
    const file = `control-${manifest.version}-${manifest.build}.json`
    writeFileSync(join(directory, file), JSON.stringify(manifest))
    return {
      file,
      uploadedAt: null,
      expiresAt: null,
      ...spec.indexOverrides,
    } satisfies ReleaseIndexEntry
  })

  writeIndex(directory, releases)

  return {
    directory,
    root,
    releases,
    cleanup() {
      rmSync(root, { recursive: true, force: true })
    },
  }
}

function writeIndex(directory: string, releases: ReleaseIndexEntry[]) {
  writeFileSync(join(directory, 'index.json'), JSON.stringify({ releases }))
}

function readManifest(directory: string, file: string) {
  return JSON.parse(
    readFileSync(join(directory, file), 'utf8')
  ) as ReleaseManifest
}

function assertOperationMap(
  actual: Record<string, string>,
  expected: Record<string, string>
) {
  assert.deepEqual({ ...actual }, expected)
}

function createYogaFor(operations: Record<string, string>) {
  return createYoga({
    schema: createSchema(),
    graphqlEndpoint: '/graphql',
    plugins: [
      usePersistedOperations({
        allowArbitraryOperations: false,
        getPersistedOperation: (hash) => operations[hash],
      }),
    ],
  })
}

async function executePersisted(
  yoga: ReturnType<typeof createYoga>,
  hash: string
) {
  return yoga.fetch('http://localhost/graphql', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      extensions: { persistedQuery: { version: 1, sha256Hash: hash } },
    }),
  })
}

test('hashes the sorted client and server operation pairs with SHA-256', () => {
  const client = { Retained: RETAINED_HASH, Current: CURRENT_HASH }
  const server = {
    [RETAINED_HASH]: RETAINED_QUERY,
    [CURRENT_HASH]: CURRENT_QUERY,
  }
  const sortedPairs = (operations: Record<string, string>) =>
    Object.entries(operations).sort(([left], [right]) =>
      left < right ? -1 : left > right ? 1 : 0
    )

  assert.equal(
    operationSetDigest(client, server),
    sha256(
      JSON.stringify({
        client: sortedPairs(client),
        server: sortedPairs(server),
      })
    )
  )
})

test('captures current client operations and refuses to overwrite a release', () => {
  const root = mkdtempSync(join(tmpdir(), 'native-operation-capture-'))
  const packageRoot = join(root, 'package')
  const publicDirectory = join(packageRoot, 'src', 'public')
  const retainedDirectory = join(packageRoot, 'retained-operations')
  const assetsDirectory = join(root, 'App.app', 'public')
  mkdirSync(publicDirectory, { recursive: true })
  mkdirSync(retainedDirectory)
  mkdirSync(assetsDirectory, { recursive: true })
  writeFileSync(
    join(publicDirectory, 'client.json'),
    JSON.stringify(CURRENT_CLIENT)
  )
  writeFileSync(
    join(publicDirectory, 'server.json'),
    JSON.stringify({ ...CURRENT_SERVER, ...RETAINED_SERVER })
  )
  writeFileSync(join(publicDirectory, 'schema.graphql'), SYNTHETIC_SCHEMA)
  writeFileSync(join(retainedDirectory, 'index.json'), '{"releases":[]}')
  writeFileSync(join(assetsDirectory, 'index.html'), '<main>synthetic</main>')

  try {
    const metadata = {
      sourceRevision: 'c'.repeat(40),
      version: '1.2.3',
      build: '17',
    }
    const lock = join(packageRoot, '.native-capture')
    mkdirSync(lock)
    assert.throws(
      () => captureNativeOperations(packageRoot, metadata, assetsDirectory),
      { code: 'EEXIST' }
    )
    rmSync(lock, { recursive: true })
    const file = captureNativeOperations(packageRoot, metadata, assetsDirectory)
    const manifest = readManifest(retainedDirectory, file)

    // Simulate interruption after publishing the manifest but before indexing it.
    writeFileSync(join(retainedDirectory, 'index.json'), '{"releases":[]}')
    assert.throws(() =>
      captureNativeOperations(
        packageRoot,
        { ...metadata, sourceRevision: 'd'.repeat(40) },
        assetsDirectory
      )
    )
    assert.deepEqual(readManifest(retainedDirectory, file), manifest)
    assert.equal(
      captureNativeOperations(
        packageRoot,
        {
          version: metadata.version,
          build: metadata.build,
          sourceRevision: metadata.sourceRevision,
        },
        assetsDirectory
      ),
      file
    )
    assert.equal(file, 'control-1.2.3-17.json')
    assert.equal(manifest.schemaVersion, 1)
    assert.equal(manifest.sourceRevision, metadata.sourceRevision)
    assert.equal(manifest.bundleId, 'ch.uzh.klicker.control')
    assert.equal(manifest.version, metadata.version)
    assert.equal(manifest.build, metadata.build)
    assert.deepEqual(manifest.client, CURRENT_CLIENT)
    assert.deepEqual(manifest.server, CURRENT_SERVER)
    assert.equal(
      manifest.assetTreeSha256,
      sha256(JSON.stringify([['index.html', sha256('<main>synthetic</main>')]]))
    )
    assert.equal(
      manifest.operationSetSha256,
      operationSetDigest(CURRENT_CLIENT, CURRENT_SERVER)
    )
    assert.deepEqual(
      JSON.parse(readFileSync(join(retainedDirectory, 'index.json'), 'utf8')),
      { releases: [{ file, uploadedAt: null, expiresAt: null }] }
    )
    assert.throws(() =>
      captureNativeOperations(packageRoot, metadata, assetsDirectory)
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('upload dates do not discard retained operations or alter document digests', () => {
  const fixture = createRetainedFixture()

  try {
    const file = fixture.releases[0].file
    const manifestPath = join(fixture.directory, file)
    const originalManifestBytes = readFileSync(manifestPath, 'utf8')
    const originalManifest = readManifest(fixture.directory, file)
    const expected = { ...CURRENT_SERVER, ...RETAINED_SERVER }

    for (const [uploadedAt, expiresAt] of [
      [null, null],
      ['2024-01-01T00:00:00Z', '2024-04-01T00:00:00Z'],
    ] as const) {
      writeIndex(fixture.directory, [{ file, uploadedAt, expiresAt }])

      const merged = mergeRetainedOperations(
        CURRENT_SERVER,
        createSchema(),
        fixture.directory
      )

      assertOperationMap(merged, expected)
      assert.equal(
        readManifest(fixture.directory, file).operationSetSha256,
        originalManifest.operationSetSha256
      )
      assert.equal(readFileSync(manifestPath, 'utf8'), originalManifestBytes)
    }
  } finally {
    fixture.cleanup()
  }
})

test('deduplicates the same retained document across releases', () => {
  const fixture = createRetainedFixture([
    { version: '1.2.3', build: '7' },
    { version: '1.2.3', build: '8' },
  ])

  try {
    const merged = mergeRetainedOperations(
      CURRENT_SERVER,
      createSchema(),
      fixture.directory
    )

    assertOperationMap(merged, {
      ...CURRENT_SERVER,
      ...RETAINED_SERVER,
    })
  } finally {
    fixture.cleanup()
  }
})

const invalidManifestCases: Array<[string, ReleaseSpec]> = [
  [
    'an invalid operation-set digest',
    { manifestOverrides: { operationSetSha256: '0'.repeat(64) } },
  ],
  [
    'an invalid asset-tree digest',
    { manifestOverrides: { assetTreeSha256: 'not-a-sha256' } },
  ],
  [
    'a malformed hash/document pair',
    {
      client: { Retained: 'not-a-hash' },
      server: { 'not-a-hash': RETAINED_QUERY },
    },
  ],
  [
    'client and server maps that disagree for a shared hash',
    {
      client: { Current: RETAINED_HASH },
      server: RETAINED_SERVER,
    },
  ],
  [
    'an operation that is invalid for the schema',
    {
      client: { Invalid: sha256(INVALID_SCHEMA_QUERY) },
      server: { [sha256(INVALID_SCHEMA_QUERY)]: INVALID_SCHEMA_QUERY },
    },
  ],
]

for (const [name, spec] of invalidManifestCases) {
  test(`rejects ${name}`, () => {
    const fixture = createRetainedFixture([spec])

    try {
      assert.throws(() =>
        mergeRetainedOperations(
          CURRENT_SERVER,
          createSchema(),
          fixture.directory
        )
      )
    } finally {
      fixture.cleanup()
    }
  })
}

test('rejects a missing indexed manifest', () => {
  const fixture = createRetainedFixture()

  try {
    rmSync(join(fixture.directory, fixture.releases[0].file))
    assert.throws(() =>
      mergeRetainedOperations(CURRENT_SERVER, createSchema(), fixture.directory)
    )
  } finally {
    fixture.cleanup()
  }
})

test('rejects an unindexed release file', () => {
  const fixture = createRetainedFixture()

  try {
    writeFileSync(join(fixture.directory, 'control-1.2.3-99.json'), '{}')
    assert.throws(() =>
      mergeRetainedOperations(CURRENT_SERVER, createSchema(), fixture.directory)
    )
  } finally {
    fixture.cleanup()
  }
})

test('rejects malformed upload dates', () => {
  const fixture = createRetainedFixture()

  try {
    writeIndex(fixture.directory, [
      { ...fixture.releases[0], uploadedAt: 'not-a-date' },
    ])
    assert.throws(() =>
      mergeRetainedOperations(CURRENT_SERVER, createSchema(), fixture.directory)
    )
  } finally {
    fixture.cleanup()
  }
})

test('rejects a current map whose hash does not match its document', () => {
  const fixture = createRetainedFixture()
  const conflictingCurrent = { [RETAINED_HASH]: CURRENT_QUERY }

  try {
    assert.throws(() =>
      mergeRetainedOperations(
        conflictingCurrent,
        createSchema(),
        fixture.directory
      )
    )
  } finally {
    fixture.cleanup()
  }
})

test('restrictive Yoga accepts current and retained hash-only operations', async () => {
  const fixture = createRetainedFixture()

  try {
    const merged = mergeRetainedOperations(
      CURRENT_SERVER,
      createSchema(),
      fixture.directory
    )
    const yoga = createYogaFor(merged)

    const currentResponse = await executePersisted(yoga, CURRENT_HASH)
    const currentResult = (await currentResponse.json()) as {
      data?: { current: string }
      errors?: unknown[]
    }
    assert.deepEqual(currentResult.data, { current: 'current-result' })
    assert.equal(currentResult.errors, undefined)

    const retainedResponse = await executePersisted(yoga, RETAINED_HASH)
    const retainedResult = (await retainedResponse.json()) as {
      data?: { retained: string }
      errors?: unknown[]
    }
    assert.deepEqual(retainedResult.data, { retained: 'retained-result' })
    assert.equal(retainedResult.errors, undefined)

    const unknownResponse = await executePersisted(yoga, sha256('unknown'))
    const unknownResult = (await unknownResponse.json()) as {
      data?: unknown
      errors?: unknown[]
    }
    assert.ok(unknownResult.errors?.length)

    const rawResponse = await yoga.fetch('http://localhost/graphql', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: CURRENT_QUERY }),
    })
    const rawResult = (await rawResponse.json()) as {
      data?: unknown
      errors?: unknown[]
    }
    assert.ok(rawResult.errors?.length)
  } finally {
    fixture.cleanup()
  }
})

test('an older operation map rejects a retained-only hash', async () => {
  const yoga = createYogaFor(CURRENT_SERVER)
  const response = await executePersisted(yoga, RETAINED_HASH)
  const result = (await response.json()) as {
    data?: unknown
    errors?: unknown[]
  }

  assert.ok(result.errors?.length)
})
