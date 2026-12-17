import { createHash } from 'node:crypto'
import {
  linkSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import {
  buildSchema,
  type GraphQLSchema,
  getOperationAST,
  parse,
  validate,
} from 'graphql'

type OperationMap = Record<string, string>
type ReleaseMetadata = {
  sourceRevision: string
  version: string
  build: string
}
type IndexEntry = {
  file: string
  uploadedAt: string | null
  expiresAt: string | null
}
const bundleId = 'ch.uzh.klicker.control'
const hashPattern = /^[a-f0-9]{64}$/
const sha256 = (value: string | Buffer) =>
  createHash('sha256').update(value).digest('hex')
const compareKeys = ([a]: [string, string], [b]: [string, string]) =>
  a < b ? -1 : a > b ? 1 : 0
const readJson = (path: string): unknown =>
  JSON.parse(readFileSync(path, 'utf8'))

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Expected an object')
  }
  return value as Record<string, unknown>
}

function keys(value: Record<string, unknown>, expected: string[]) {
  if (
    Object.keys(value).length !== expected.length ||
    expected.some((key) => !Object.hasOwn(value, key))
  ) {
    throw new Error('Unexpected manifest fields')
  }
}

function operationMap(value: unknown): OperationMap {
  const entries = Object.entries(object(value))
  if (
    entries.length === 0 ||
    entries.some(([, entry]) => typeof entry !== 'string')
  ) {
    throw new Error('Expected a nonempty operation map')
  }
  return Object.fromEntries(entries) as OperationMap
}

export function operationSetDigest(client: OperationMap, server: OperationMap) {
  const sorted = (map: OperationMap) => Object.entries(map).sort(compareKeys)
  return sha256(
    JSON.stringify({ client: sorted(client), server: sorted(server) })
  )
}

function validateServer(server: OperationMap, schema: GraphQLSchema) {
  for (const [hash, document] of Object.entries(server)) {
    if (!hashPattern.test(hash) || sha256(document) !== hash) {
      throw new Error('Persisted operation hash mismatch')
    }
    if (validate(schema, parse(document)).length > 0) {
      throw new Error(
        `Persisted operation is incompatible with schema: ${hash}`
      )
    }
  }
}

function validatePair(
  client: OperationMap,
  server: OperationMap,
  schema: GraphQLSchema
) {
  validateServer(server, schema)
  for (const [name, hash] of Object.entries(client)) {
    if (
      !/^[_A-Za-z][_0-9A-Za-z]*$/.test(name) ||
      !Object.hasOwn(server, hash) ||
      getOperationAST(parse(server[hash]!), name)?.name?.value !== name
    ) {
      throw new Error('Client/server operation pair mismatch')
    }
  }
  if (
    Object.keys(server).some((hash) => !Object.values(client).includes(hash))
  ) {
    throw new Error('Unreferenced retained operation')
  }
}

function releaseFile(metadata: ReleaseMetadata) {
  if (
    !/^[a-f0-9]{40}$/.test(metadata.sourceRevision) ||
    !/^\d+\.\d+(?:\.\d+)?$/.test(metadata.version) ||
    !/^\d+$/.test(metadata.build)
  ) {
    throw new Error('Invalid native release identity')
  }
  return `control-${metadata.version}-${metadata.build}.json`
}

function readIndex(directory: string, recoveringFile?: string): IndexEntry[] {
  const index = object(readJson(join(directory, 'index.json')))
  keys(index, ['releases'])
  if (!Array.isArray(index.releases)) throw new Error('Invalid release index')
  const files = new Set<string>()
  const entries = index.releases.map((value) => {
    const entry = object(value)
    keys(entry, ['file', 'uploadedAt', 'expiresAt'])
    if (
      typeof entry.file !== 'string' ||
      !/^control-\d+\.\d+(?:\.\d+)?-\d+\.json$/.test(entry.file) ||
      files.has(entry.file)
    ) {
      throw new Error('Invalid or duplicate release file')
    }
    files.add(entry.file)
    const date = (value: unknown) =>
      typeof value === 'string' &&
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value) &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().replace('.000Z', 'Z') ===
        value.replace('.000Z', 'Z')
    if (
      !(entry.uploadedAt === null && entry.expiresAt === null) &&
      !(
        date(entry.uploadedAt) &&
        date(entry.expiresAt) &&
        Date.parse(entry.expiresAt as string) >
          Date.parse(entry.uploadedAt as string)
      )
    ) {
      throw new Error('Invalid release dates')
    }
    return entry as IndexEntry
  })
  for (const file of readdirSync(directory)) {
    if (
      file !== 'index.json' &&
      ((!files.has(file) && file !== recoveringFile) ||
        !lstatSync(join(directory, file)).isFile())
    ) {
      throw new Error(`Unindexed or invalid retained operation file: ${file}`)
    }
  }
  return entries
}

export function mergeRetainedOperations(
  current: OperationMap,
  schema: GraphQLSchema,
  directory: string
): OperationMap {
  validateServer(current, schema)
  const merged = Object.assign(Object.create(null), current) as OperationMap
  for (const entry of readIndex(directory)) {
    const manifest = object(readJson(join(directory, entry.file)))
    keys(manifest, [
      'schemaVersion',
      'sourceRevision',
      'bundleId',
      'version',
      'build',
      'assetTreeSha256',
      'operationSetSha256',
      'client',
      'server',
    ])
    if (
      manifest.schemaVersion !== 1 ||
      manifest.bundleId !== bundleId ||
      typeof manifest.sourceRevision !== 'string' ||
      typeof manifest.version !== 'string' ||
      typeof manifest.build !== 'string' ||
      releaseFile(manifest as ReleaseMetadata) !== entry.file ||
      typeof manifest.assetTreeSha256 !== 'string' ||
      !hashPattern.test(manifest.assetTreeSha256)
    ) {
      throw new Error('Invalid native operation manifest')
    }
    const client = operationMap(manifest.client)
    const server = operationMap(manifest.server)
    if (operationSetDigest(client, server) !== manifest.operationSetSha256) {
      throw new Error('Operation set digest mismatch')
    }
    validatePair(client, server, schema)
    for (const [hash, document] of Object.entries(server)) {
      if (Object.hasOwn(merged, hash) && merged[hash] !== document) {
        throw new Error('Conflicting persisted operation')
      }
      merged[hash] = document
    }
  }
  return merged
}

function assetTreeDigest(directory: string) {
  const files: [string, string][] = []
  function visit(path: string) {
    for (const name of readdirSync(path)) {
      const file = join(path, name)
      const stat = lstatSync(file)
      if (stat.isDirectory()) visit(file)
      else if (stat.isFile())
        files.push([
          relative(directory, file).split('\\').join('/'),
          sha256(readFileSync(file)),
        ])
      else throw new Error('Unsupported native asset entry')
    }
  }
  visit(directory)
  if (files.length === 0) throw new Error('Native assets are empty')
  return sha256(JSON.stringify(files.sort(compareKeys)))
}

export function captureNativeOperations(
  packageRoot: string,
  metadata: ReleaseMetadata,
  assetsDirectory: string
) {
  const file = releaseFile(metadata)
  const directory = join(packageRoot, 'retained-operations')
  const client = operationMap(
    readJson(join(packageRoot, 'src/public/client.json'))
  )
  const generated = operationMap(
    readJson(join(packageRoot, 'src/public/server.json'))
  )
  const server = Object.fromEntries(
    Object.values(client).map((hash) => {
      if (!Object.hasOwn(generated, hash))
        throw new Error('Missing current client operation')
      return [hash, generated[hash]!]
    })
  )
  const schema = buildSchema(
    readFileSync(join(packageRoot, 'src/public/schema.graphql'), 'utf8')
  )
  validatePair(client, server, schema)
  const manifest = {
    schemaVersion: 1,
    sourceRevision: metadata.sourceRevision,
    version: metadata.version,
    build: metadata.build,
    bundleId,
    assetTreeSha256: assetTreeDigest(assetsDirectory),
    operationSetSha256: operationSetDigest(client, server),
    client,
    server,
  }
  // Stage beside the release directory so readers never see partial JSON.
  // Exclusive creation serializes the index read and replacement across builds.
  const staging = join(packageRoot, '.native-capture')
  mkdirSync(staging)
  try {
    const entries = readIndex(directory, file)
    if (entries.some((entry) => entry.file === file))
      throw new Error('Release already captured')
    entries.push({ file, uploadedAt: null, expiresAt: null })
    const index = join(staging, 'index.json')
    writeFileSync(index, `${JSON.stringify({ releases: entries }, null, 2)}\n`)
    const contents = `${JSON.stringify(manifest, null, 2)}\n`
    const staged = join(staging, file)
    writeFileSync(staged, contents)
    const destination = join(directory, file)
    try {
      linkSync(staged, destination)
    } catch (error) {
      // A previous capture may have stopped after publishing this exact file.
      if (
        (error as NodeJS.ErrnoException).code !== 'EEXIST' ||
        readFileSync(destination, 'utf8') !== contents
      )
        throw error
    }
    renameSync(index, join(directory, 'index.json'))
    return file
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
}

if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
  const [, , command, sourceRevision, version, build, assetsDirectory] =
    process.argv
  if (command === 'merge') {
    const path = join(packageRoot, 'src/public/server.json')
    const schema = buildSchema(
      readFileSync(join(packageRoot, 'src/public/schema.graphql'), 'utf8')
    )
    const merged = mergeRetainedOperations(
      operationMap(readJson(path)),
      schema,
      join(packageRoot, 'retained-operations')
    )
    writeFileSync(path, `${JSON.stringify(merged, null, 2)}\n`)
  } else if (
    command === 'capture' &&
    sourceRevision &&
    version &&
    build &&
    assetsDirectory
  ) {
    console.log(
      captureNativeOperations(
        packageRoot,
        { sourceRevision, version, build },
        resolve(assetsDirectory)
      )
    )
  } else {
    throw new Error(
      'Usage: retainNativeOperations.ts merge | capture <source-revision> <version> <build> <App.app/public>'
    )
  }
}
