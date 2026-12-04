import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { setTimeout as delay } from 'node:timers/promises'
import pg from 'pg'

const docker = [
  '/usr/bin/docker',
  '/usr/local/bin/docker',
  '/opt/homebrew/bin/docker',
  '/Applications/Docker.app/Contents/Resources/bin/docker',
].find((path) => existsSync(path))
if (!docker) throw Error('The pilot preview worker requires a Docker CLI.')

const database = new pg.Client({ connectionString: process.env.DATABASE_URL })
if (!process.env.DATABASE_URL) throw Error('A pilot database URL is required.')
const failed = new Set()
await database.connect()
try {
  do {
    // Page through failures too, so a document that cannot render cannot starve later captures.
    const pending = await database.query(
      'SELECT "instanceId","participantId",digest FROM "ArtifactHistoryState" WHERE thumbnail IS NULL ORDER BY "instanceId","participantId",digest'
    )
    for (const { instanceId, participantId, digest } of pending.rows) {
      const key = [instanceId, participantId, digest]
      const stateKey = key.join(':')
      if (failed.has(stateKey)) continue
      const row = await database.query(
        'SELECT source FROM "ArtifactHistoryState" WHERE "instanceId"=$1 AND "participantId"=$2 AND digest=$3 AND thumbnail IS NULL',
        key
      )
      if (!row.rowCount) continue
      try {
        const source = gunzipSync(row.rows[0].source, {
          maxOutputLength: 100000,
        })
        if (createHash('sha256').update(source).digest('hex') !== digest)
          throw Error()
        const run = spawnSync(
          docker,
          [
            'run',
            '--rm',
            '-i',
            '--network=none',
            '--read-only',
            '--user=1000:1000',
            '--cap-drop=ALL',
            '--security-opt=no-new-privileges',
            '--memory=512m',
            '--cpus=1',
            '--pids-limit=140',
            '--tmpfs',
            '/tmp:rw,nosuid,nodev,size=128m,mode=1777',
            '--entrypoint=/usr/bin/timeout',
            'klicker-artifact-history:local',
            '20',
            'node',
            '/opt/render.mjs',
          ],
          { input: source, timeout: 30000, maxBuffer: 2 ** 20 }
        )
        const image = run.stdout
        if (
          run.status !== 0 ||
          image?.toString('ascii', 0, 4) !== 'RIFF' ||
          image.toString('ascii', 8, 12) !== 'WEBP'
        )
          throw Error()
        await database.query(
          'UPDATE "ArtifactHistoryState" SET thumbnail=$4 WHERE "instanceId"=$1 AND "participantId"=$2 AND digest=$3 AND thumbnail IS NULL',
          [...key, image]
        )
      } catch {
        failed.add(stateKey)
        console.error(
          'Artifact preview could not be rendered. Restart the worker to retry.'
        )
      }
    }
    if (!process.argv.includes('--watch')) break
    await delay(15000)
  } while (true)
} finally {
  await database.end()
}
