import { chmodSync, lstatSync, mkdirSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import { cleanupRailwayPreview } from './railway-lifecycle.mjs'

export const WORKER_HEARTBEAT_MAX_AGE_MS = 60_000

const databaseFile = 'expiry.sqlite'
const generationPattern = /^[a-f0-9]{24}$/
const revisionPattern = /^[a-f0-9]{40}$/
const zonePattern = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/
const schema = [
  'CREATE TABLE IF NOT EXISTS leases (',
  'generation TEXT PRIMARY KEY, project_id TEXT NOT NULL,',
  'name TEXT NOT NULL, revision TEXT NOT NULL, domain TEXT NOT NULL,',
  'expires_at TEXT NOT NULL, cleanup_at TEXT NOT NULL,',
  'environment_id TEXT, failed INTEGER NOT NULL, absent INTEGER NOT NULL,',
  'reserved_at TEXT NOT NULL, bound_at TEXT, failed_at TEXT, absent_at TEXT);',
  'CREATE UNIQUE INDEX IF NOT EXISTS leases_one_open',
  'ON leases(project_id) WHERE absent = 0;',
  'CREATE TABLE IF NOT EXISTS worker (',
  'project_id TEXT PRIMARY KEY, updated_at INTEGER NOT NULL);',
].join('\n')

function require(ok, message) {
  if (!ok) throw new Error(`Expiry store refused: ${message}`)
}

function project(projectId) {
  require(typeof projectId === 'string' &&
    projectId.trim() === projectId &&
    projectId.length > 0 &&
    projectId.length <= 200 &&
    !projectId.includes('\0'), 'invalid project ID')
  return projectId
}

function stateDirectory(directory) {
  require(typeof directory === 'string' &&
    isAbsolute(directory), 'state directory is not absolute')
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const metadata = lstatSync(directory)
  require(metadata.isDirectory() &&
    !metadata.isSymbolicLink() &&
    (metadata.mode & 0o077) === 0, 'state directory is not a regular directory')
  return directory
}

function utc(value, name) {
  require(typeof value === 'string', `${name} is not a timestamp`)
  const time = Date.parse(value)
  require(Number.isFinite(time) &&
    new Date(time).toISOString() === value, `${name} is not a UTC timestamp`)
  return time
}

function identity(projectId, candidate, { environment = 'optional' } = {}) {
  require(candidate && typeof candidate === 'object', 'invalid identity')
  require(candidate.projectId === projectId, 'project does not match')
  require(generationPattern.test(candidate.generation), 'invalid generation')
  require(candidate.name ===
    `klicker-${candidate.generation}`, 'environment name does not match generation')
  require(revisionPattern.test(candidate.revision), 'invalid revision')
  const prefix = `*.${candidate.generation}.`
  require(typeof candidate.domain === 'string' &&
    candidate.domain.startsWith(prefix) &&
    candidate.domain.length <= 253 &&
    zonePattern.test(
      candidate.domain.slice(prefix.length)
    ), 'domain is not generation wildcard')
  const cleanupAt = utc(candidate.cleanupAt, 'cleanup deadline')
  const expiresAt = utc(candidate.expiresAt, 'expiry deadline')
  require(cleanupAt === expiresAt - 180_000, 'cleanup deadline is invalid')
  let environmentId
  if (
    candidate.environmentId !== undefined &&
    candidate.environmentId !== null
  ) {
    require(typeof candidate.environmentId === 'string' &&
      candidate.environmentId.trim() === candidate.environmentId &&
      candidate.environmentId.length > 0 &&
      candidate.environmentId.length <= 200 &&
      !candidate.environmentId.includes('\0'), 'invalid environment ID')
    environmentId = candidate.environmentId
  }
  require(environment !== 'required' ||
    environmentId !== undefined, 'environment ID is required')
  return {
    projectId,
    generation: candidate.generation,
    name: candidate.name,
    revision: candidate.revision,
    domain: candidate.domain,
    expiresAt: candidate.expiresAt,
    cleanupAt: candidate.cleanupAt,
    ...(environmentId === undefined ? {} : { environmentId }),
  }
}

function same(left, right) {
  return [
    'projectId',
    'generation',
    'name',
    'revision',
    'domain',
    'expiresAt',
    'cleanupAt',
  ].every((key) => left[key] === right[key])
}

function openDatabase(directory) {
  const path = join(stateDirectory(directory), databaseFile)
  try {
    const file = lstatSync(path)
    require(file.isFile() &&
      file.nlink === 1 &&
      (file.mode & 0o077) === 0, 'unsafe database')
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  const db = new DatabaseSync(path)
  try {
    db.exec('PRAGMA busy_timeout = 5000')
    db.exec('PRAGMA journal_mode = WAL')
    db.exec('PRAGMA synchronous = FULL')
    db.exec(schema)
    chmodSync(path, 0o600)
    return db
  } catch (error) {
    db.close()
    throw error
  }
}

function transaction(db, action) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const value = action()
    db.exec('COMMIT')
    return value
  } catch (error) {
    try {
      db.exec('ROLLBACK')
    } catch {
      // Preserve the operation error that still leaves durable state fenced.
    }
    throw error
  }
}

function readLease(db, projectId, generation) {
  require(generationPattern.test(generation), 'invalid generation')
  const row = db
    .prepare('SELECT * FROM leases WHERE project_id = ? AND generation = ?')
    .get(projectId, generation)
  if (!row) return undefined
  require((row.failed === 0 || row.failed === 1) &&
    (row.absent === 0 || row.absent === 1), 'invalid stored state')
  const stored = identity(
    projectId,
    {
      projectId: row.project_id,
      generation: row.generation,
      name: row.name,
      revision: row.revision,
      domain: row.domain,
      expiresAt: row.expires_at,
      cleanupAt: row.cleanup_at,
      ...(row.environment_id === null
        ? {}
        : { environmentId: row.environment_id }),
    },
    { environment: 'optional' }
  )
  return {
    ...stored,
    environmentId: row.environment_id,
    failed: row.failed === 1,
    absent: row.absent === 1,
    reservedAt: row.reserved_at,
    ...(row.bound_at ? { boundAt: row.bound_at } : {}),
    ...(row.failed_at ? { failedAt: row.failed_at } : {}),
    ...(row.absent_at ? { absentAt: row.absent_at } : {}),
  }
}

function publicLease(record) {
  return {
    projectId: record.projectId,
    generation: record.generation,
    name: record.name,
    revision: record.revision,
    domain: record.domain,
    expiresAt: record.expiresAt,
    cleanupAt: record.cleanupAt,
    ...(record.environmentId === null
      ? {}
      : { environmentId: record.environmentId }),
    ...(record.failed ? { failed: true } : {}),
    ...(record.absent ? { absent: true, absentAt: record.absentAt } : {}),
  }
}

function heartbeatFresh(db, projectId) {
  const row = db
    .prepare('SELECT updated_at FROM worker WHERE project_id = ?')
    .get(projectId)
  if (!row) return false
  const age = Date.now() - row.updated_at
  return age >= -5_000 && age <= WORKER_HEARTBEAT_MAX_AGE_MS
}

function touchHeartbeat(db, projectId) {
  db.prepare(
    'INSERT INTO worker(project_id, updated_at) VALUES (?, ?) ' +
      'ON CONFLICT(project_id) DO UPDATE SET updated_at = excluded.updated_at'
  ).run(projectId, Date.now())
}

export function createExpiryStore({ directory, projectId }) {
  const state = stateDirectory(directory)
  const owner = project(projectId)
  const db = openDatabase(state)

  const reserveAndSchedule = (candidate) => {
    const reserved = identity(owner, candidate)
    return transaction(db, () => {
      if (
        !heartbeatFresh(db, owner) ||
        Date.parse(reserved.expiresAt) > Date.now() + 7_200_000 ||
        Date.now() >= Date.parse(reserved.cleanupAt)
      )
        return false
      const open = db
        .prepare(
          'SELECT generation FROM leases WHERE project_id = ? AND absent = 0'
        )
        .get(owner)
      if (open || readLease(db, owner, reserved.generation)) return false
      db.prepare(
        'INSERT INTO leases(generation, project_id, name, revision, domain, ' +
          'expires_at, cleanup_at, environment_id, failed, absent, ' +
          'reserved_at) ' +
          'VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 0, 0, ?)'
      ).run(
        reserved.generation,
        owner,
        reserved.name,
        reserved.revision,
        reserved.domain,
        reserved.expiresAt,
        reserved.cleanupAt,
        new Date().toISOString()
      )
      return true
    })
  }

  const bind = (candidate) => {
    const lease = identity(owner, candidate, { environment: 'required' })
    return transaction(db, () => {
      const record = readLease(db, owner, lease.generation)
      if (!record || record.failed || record.absent) return false
      if (!same(record, lease))
        throw new Error('Expiry store refused: bind identity changed')
      if (Date.now() >= Date.parse(record.cleanupAt)) return false
      if (record.environmentId !== null) {
        return record.environmentId === lease.environmentId
      }
      const changed = db
        .prepare(
          'UPDATE leases SET environment_id = ?, bound_at = ? ' +
            'WHERE project_id = ? AND generation = ? AND absent = 0 ' +
            'AND failed = 0 AND environment_id IS NULL'
        )
        .run(
          lease.environmentId,
          new Date().toISOString(),
          owner,
          lease.generation
        ).changes
      return changed === 1
    })
  }

  const recordFailure = (candidate) => {
    const failed = identity(owner, candidate)
    return transaction(db, () => {
      const record = readLease(db, owner, failed.generation)
      if (!record || record.absent) return false
      if (!same(record, failed))
        throw new Error('Expiry store refused: failure identity changed')
      if (record.failed) return true
      db.prepare(
        'UPDATE leases SET failed = 1, failed_at = ? ' +
          'WHERE project_id = ? AND generation = ? AND absent = 0'
      ).run(new Date().toISOString(), owner, failed.generation)
      return true
    })
  }

  const lease = (generation) => {
    const record = readLease(db, owner, generation)
    return record ? publicLease(record) : undefined
  }

  const markAbsent = (candidate) => {
    const absent = identity(owner, candidate)
    return transaction(db, () => {
      const record = readLease(db, owner, absent.generation)
      if (!record || !same(record, absent)) {
        if (!record) return false
        throw new Error('Expiry store refused: absence identity changed')
      }
      if (
        !record.environmentId ||
        record.environmentId !== absent.environmentId ||
        (!record.failed && Date.now() < Date.parse(record.cleanupAt))
      )
        return false
      if (record.absent) return true
      db.prepare(
        'UPDATE leases SET absent = 1, absent_at = ? ' +
          'WHERE project_id = ? AND generation = ? AND absent = 0'
      ).run(new Date().toISOString(), owner, absent.generation)
      return true
    })
  }

  const store = {
    close: () => db.close(),
    pendingGeneration: () =>
      db
        .prepare(
          'SELECT generation FROM leases WHERE project_id = ? AND absent = 0'
        )
        .get(owner)?.generation,
    heartbeat: () => transaction(db, () => touchHeartbeat(db, owner)),
    reserveAndSchedule,
    bind,
    lease,
    recordFailure,
    markAbsent,
  }
  Object.defineProperty(store, 'projectId', { value: owner, enumerable: true })
  return store
}

// The partial unique index permits at most one outstanding environment.
// Network requests are deliberately outside SQLite write transactions.
export async function sweepExpired(controller) {
  require(typeof controller.graphql === 'function' &&
    typeof controller.verifyAbsent ===
      'function', 'worker capabilities missing')
  const generation = controller.pendingGeneration()
  const result = {
    cleaned: [],
    retained: [],
    unbound: [],
    heartbeatUpdated: false,
  }
  if (generation) {
    const lease = controller.lease(generation)
    require(lease, 'missing lease')
    if (
      !lease.absent &&
      (lease.failed || Date.now() >= Date.parse(lease.cleanupAt))
    ) {
      if (!lease.environmentId) {
        controller.recordFailure(lease)
        result.unbound.push(generation)
        return result
      }
      try {
        await cleanupRailwayPreview(controller, generation)
        require(controller.markAbsent(lease) === true, 'absence unconfirmed')
        result.cleaned.push(generation)
      } catch (error) {
        controller.recordFailure(lease)
        const reason =
          error?.message ===
          'Railway preview refused: environment identity changed'
            ? 'environment identity changed'
            : 'cleanup unconfirmed'
        result.retained.push({ generation, reason })
        return result
      }
    }
  }
  controller.heartbeat()
  result.heartbeatUpdated = true
  return result
}
