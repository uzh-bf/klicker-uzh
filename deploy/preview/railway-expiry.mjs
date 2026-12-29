import { chmodSync, lstatSync, mkdirSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

import {
  cleanupRailwayPreview,
  DELETION_CLAIM_MS,
} from './railway-lifecycle.mjs'

export const WORKER_HEARTBEAT_MAX_AGE_MS = 60_000

const databaseFile = 'expiry.sqlite'
const generationPattern = /^[a-f0-9]{24}$/
const revisionPattern = /^[a-f0-9]{40}$/
const requestIdPattern = /^[a-f0-9]{64}$/
const targetPattern = /^(?:pr:[1-9][0-9]*|branch:[A-Za-z0-9_][A-Za-z0-9_/.-]*)$/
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
  // Keep both command IDs after retirement. Legacy leases need no backfill.
  'CREATE TABLE IF NOT EXISTS requests (',
  'generation TEXT PRIMARY KEY, project_id TEXT NOT NULL,',
  'request_id TEXT NOT NULL UNIQUE, stop_id TEXT UNIQUE,',
  'target TEXT NOT NULL, revision TEXT NOT NULL, alias TEXT NOT NULL,',
  'hours INTEGER NOT NULL, ready INTEGER NOT NULL DEFAULT 0,',
  'approval_digest TEXT NOT NULL, quote_cents INTEGER NOT NULL, prepare_until INTEGER NOT NULL,',
  'retired INTEGER NOT NULL DEFAULT 0);',
  'CREATE TABLE IF NOT EXISTS idle_stops (request_id TEXT PRIMARY KEY);',
  'CREATE TABLE IF NOT EXISTS cleanup_attempts (generation TEXT PRIMARY KEY, started_at INTEGER NOT NULL);',
  'CREATE UNIQUE INDEX IF NOT EXISTS requests_one_open',
  'ON requests(project_id) WHERE retired = 0;',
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
    .prepare(
      'SELECT leases.*, requests.request_id, requests.stop_id FROM leases ' +
        'LEFT JOIN requests USING (project_id, generation) ' +
        'WHERE project_id = ? AND generation = ?'
    )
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
    claimed: row.request_id !== null,
    stopRequested: row.stop_id !== null,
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
    ...(record.stopRequested ? { stopRequested: true } : {}),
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

function validTarget(target) {
  return (
    typeof target === 'string' &&
    targetPattern.test(target) &&
    !target.includes('..') &&
    !target.endsWith('.') &&
    !/(?:\/\.|\/\/|\/$|\.lock(?:\/|$))/.test(target)
  )
}

function validGeneration(generation) {
  return typeof generation === 'string' && generationPattern.test(generation)
}

export function createExpiryStore({ directory, projectId }) {
  const state = stateDirectory(directory)
  const owner = project(projectId)
  const db = openDatabase(state)

  const pendingGeneration = () =>
    db
      .prepare(
        'SELECT generation FROM leases WHERE project_id = ? AND absent = 0'
      )
      .get(owner)?.generation

  const leaseConflict = (generation) =>
    pendingGeneration() ||
    db.prepare('SELECT 1 FROM leases WHERE generation = ?').get(generation)

  const openRequest = () =>
    db
      .prepare('SELECT * FROM requests WHERE project_id = ? AND retired = 0')
      .get(owner)

  // Both commands share one replay namespace under BEGIN IMMEDIATE.
  const unusedId = (id) =>
    typeof id === 'string' &&
    requestIdPattern.test(id) &&
    !db.prepare('SELECT 1 FROM idle_stops WHERE request_id = ?').get(id) &&
    !db
      .prepare('SELECT 1 FROM requests WHERE request_id = ? OR stop_id = ?')
      .get(id, id)

  const claimRequest = (input, prepareUntil = Date.now() + 30 * 60_000) => {
    const { requestId, target, revision, alias, generation, hours } =
      input ?? {}
    if (
      !Number.isSafeInteger(prepareUntil) ||
      prepareUntil <= Date.now() ||
      prepareUntil > Date.now() + 30 * 60_000 ||
      !requestIdPattern.test(input?.approvalDigest ?? '') ||
      !Number.isSafeInteger(input?.quoteCents) ||
      input.quoteCents <= 0 ||
      !validTarget(target) ||
      !validGeneration(generation) ||
      typeof revision !== 'string' ||
      !revisionPattern.test(revision) ||
      typeof alias !== 'string' ||
      !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(alias) ||
      (hours !== 1 && hours !== 2)
    )
      return false
    return transaction(db, () => {
      if (
        !heartbeatFresh(db, owner) ||
        openRequest() ||
        leaseConflict(generation) ||
        !unusedId(requestId)
      )
        return false
      const insert = db.prepare(`
        INSERT INTO requests
          (request_id, project_id, target, revision, alias, generation, hours, approval_digest, quote_cents, prepare_until)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(generation) DO NOTHING
      `)
      return (
        insert.run(
          requestId,
          owner,
          target,
          revision,
          alias,
          generation,
          hours,
          input.approvalDigest,
          input.quoteCents,
          prepareUntil
        ).changes === 1
      )
    })
  }

  const request = (target) => {
    if (!validTarget(target)) return undefined
    const row = db
      .prepare(`
      SELECT request_id AS requestId, target, requests.revision,
        alias, generation, hours, approval_digest AS approvalDigest, quote_cents AS quoteCents,
        CASE WHEN retired THEN 'absent'
             WHEN failed THEN 'failed'
             WHEN stop_id IS NOT NULL THEN 'stopping'
             WHEN ready THEN 'running'
             WHEN reserved_at IS NOT NULL THEN 'reserved'
             ELSE 'preparing' END AS state
      FROM requests LEFT JOIN leases USING (project_id, generation)
      WHERE project_id = ? AND target = ? ORDER BY requests.rowid DESC LIMIT 1
    `)
      .get(owner, target)
    return row && { ...row }
  }

  const requestStop = (target, generation, requestId) => {
    if (
      !validTarget(target) ||
      (generation !== undefined && !validGeneration(generation))
    )
      return false
    return transaction(db, () => {
      if (!unusedId(requestId)) return false
      if (generation === undefined) {
        // Even a no-op stop must stay spent across a later start on this target.
        if (openRequest()?.target === target && !openRequest()?.stop_id)
          return false
        db.prepare('INSERT INTO idle_stops(request_id) VALUES (?)').run(
          requestId
        )
        return true
      }
      // Only before reservation is the absence of a remote create certain.
      const stop = db.prepare(`
        UPDATE requests SET stop_id = ?, retired = NOT EXISTS
          (SELECT 1 FROM leases WHERE generation = requests.generation)
        WHERE project_id = ? AND target = ? AND generation = ?
          AND retired = 0 AND stop_id IS NULL
      `)
      return stop.run(requestId, owner, target, generation).changes === 1
    })
  }

  const cancelPreparation = (generation) => {
    if (!validGeneration(generation)) return false
    const cancel = db.prepare(`
      UPDATE requests SET retired = 1
      WHERE project_id = ? AND generation = ? AND retired = 0
        AND NOT EXISTS (SELECT 1 FROM leases WHERE generation = requests.generation)
    `)
    return cancel.run(owner, generation).changes === 1
  }

  // No provider create is possible until a lease exists. After launcher loss
  // expire only claims that never reached that point, keeping their replay IDs.
  const expirePreparation = () =>
    transaction(db, () => {
      const row = openRequest()
      if (
        row &&
        Date.now() >= row.prepare_until &&
        cancelPreparation(row.generation)
      ) {
        return { target: row.target, generation: row.generation }
      }
      return undefined
    })

  const active = (record) =>
    !record.stopRequested &&
    !record.absent &&
    !record.failed &&
    Date.now() < Date.parse(record.cleanupAt)

  const canProceed = (generation) =>
    transaction(db, () => {
      if (!validGeneration(generation) || !heartbeatFresh(db, owner))
        return false
      const record = readLease(db, owner, generation)
      if (record) return active(record)
      const claim = openRequest()
      return (
        claim?.generation === generation && Date.now() < claim.prepare_until
      )
    })

  const markReady = (generation) =>
    transaction(db, () => {
      if (!validGeneration(generation) || !heartbeatFresh(db, owner))
        return false
      const record = readLease(db, owner, generation)
      if (!record?.environmentId || !active(record)) return false
      const ready = db.prepare(
        'UPDATE requests SET ready = 1 ' +
          'WHERE project_id = ? AND generation = ? AND retired = 0'
      )
      return ready.run(owner, generation).changes === 1
    })

  const reserveAndSchedule = (candidate) => {
    const reserved = identity(owner, candidate)
    return transaction(db, () => {
      const claim = openRequest()
      const maxLifetime = (claim?.hours ?? 2) * 3_600_000
      if (
        !heartbeatFresh(db, owner) ||
        leaseConflict(reserved.generation) ||
        Date.parse(reserved.expiresAt) > Date.now() + maxLifetime ||
        Date.now() >= Date.parse(reserved.cleanupAt)
      )
        return false
      if (claim) {
        if (
          Date.now() >= claim.prepare_until ||
          claim.generation !== reserved.generation ||
          claim.revision !== reserved.revision
        )
          return false
      } else if (
        db
          .prepare('SELECT 1 FROM requests WHERE generation = ?')
          .get(reserved.generation)
      ) {
        // A cancelled or stopped claim cannot fall back to legacy admission.
        return false
      }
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
      if (!record || record.absent) return false
      if (!same(record, lease))
        throw new Error('Expiry store refused: bind identity changed')
      // A create may finish after a stop or deadline, even after a sweep.
      // Keep the confirmed ID for cleanup without reopening the lease.
      const expired = Date.now() >= Date.parse(record.cleanupAt)
      const lateCreate =
        record.claimed &&
        !record.environmentId &&
        (record.stopRequested || expired)
      if ((record.failed || expired) && !lateCreate) return false
      if (record.environmentId !== null) {
        return record.environmentId === lease.environmentId
      }
      const changed = db
        .prepare(
          'UPDATE leases SET environment_id = ?, bound_at = ? ' +
            'WHERE project_id = ? AND generation = ? AND absent = 0 ' +
            'AND environment_id IS NULL'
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
        active(record)
      )
        return false
      if (record.absent) return true
      db.prepare(
        'UPDATE leases SET absent = 1, absent_at = ? ' +
          'WHERE project_id = ? AND generation = ? AND absent = 0'
      ).run(new Date().toISOString(), owner, absent.generation)
      db.prepare(
        'UPDATE requests SET retired = 1 WHERE project_id = ? AND generation = ?'
      ).run(owner, absent.generation)
      return true
    })
  }

  // A lost acknowledgment can be reconciled on a later inventory. Keep
  // the mutation exclusive beyond the provider's 20 second request timeout.
  const claimDeletion = (generation, environmentId) =>
    transaction(db, () => {
      const lease = readLease(db, owner, generation)
      if (
        !lease ||
        lease.absent ||
        active(lease) ||
        !lease.environmentId ||
        lease.environmentId !== environmentId
      )
        return false
      const now = Date.now()
      return (
        db
          .prepare(`
      INSERT INTO cleanup_attempts (generation,started_at) VALUES (?,?)
      ON CONFLICT(generation) DO UPDATE SET started_at=excluded.started_at WHERE started_at<=?
    `)
          .run(generation, now, now - DELETION_CLAIM_MS).changes === 1
      )
    })

  const store = {
    close: () => db.close(),
    pendingGeneration,
    heartbeat: () => transaction(db, () => touchHeartbeat(db, owner)),
    claimRequest,
    claimDeletion,
    request,
    requestStop,
    cancelPreparation,
    expirePreparation,
    canProceed,
    markReady,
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
  const expiredPreparation = controller.expirePreparation()
  const generation = controller.pendingGeneration()
  const result = {
    ...(expiredPreparation ? { expiredPreparation } : {}),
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
      (lease.stopRequested ||
        lease.failed ||
        Date.now() >= Date.parse(lease.cleanupAt))
    ) {
      if (!lease.environmentId) {
        if (!lease.stopRequested) controller.recordFailure(lease)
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
