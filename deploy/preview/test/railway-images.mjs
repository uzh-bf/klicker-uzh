// Test-only command transport. The real resolver validates the workflow,
// source checks, artifact members, findings and OCI platform on each start.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  expectedPhysicalTargets,
  REQUIRED_CONTEXTS,
  WORKFLOW_PATH,
} from '../resolve-images.mjs'

function output(value) {
  return { stdout: Buffer.from(JSON.stringify(value)) }
}

export function imageTransport({ badScan = false, cold = false } = {}) {
  let dispatches = 0,
    expected
  let run, checks, artifacts, jobs, members, control
  const time = '2026-01-01T00:00:00Z'
  const configure = (envelope) => {
    expected = envelope
    const { revision, platform } = envelope.request
    control = envelope.producer.controlRevision
    const repository = envelope.producer.repository
    run = {
      id: 12,
      run_attempt: 1,
      head_sha: control,
      path: WORKFLOW_PATH,
      event: 'workflow_dispatch',
      repository: { full_name: repository },
      display_title: envelope.correlation,
      status: 'completed',
      conclusion: 'success',
    }
    checks = REQUIRED_CONTEXTS.map((name, i) => ({
      id: i + 1,
      name,
      head_sha: revision,
      app: { slug: 'github-actions' },
      status: 'completed',
      conclusion: 'success',
    }))
    jobs = []
    artifacts = []
    members = new Map()
    const job = (name) =>
      jobs.push({
        id: jobs.length + 1,
        run_id: run.id,
        run_attempt: run.run_attempt,
        name,
        head_sha: control,
        status: 'completed',
        conclusion: 'success',
        started_at: time,
      })
    const artifact = (name, contents) => {
      const id = artifacts.length + 1
      artifacts.push({
        id,
        name,
        expired: false,
        size_in_bytes: 100,
        created_at: time,
      })
      members.set(id, contents)
    }
    const receipts = []
    for (const { target, configurationDigest } of expectedPhysicalTargets(
      envelope.request.targets
    ).values()) {
      const digest = 'sha256:' + 'f'.repeat(64)
      const image = 'ghcr.io/' + repository + '/' + target.image
      const id = target.id
      receipts.push({
        ...envelope.producer,
        revision,
        platform,
        configurationDigest,
        target: id,
        runId: String(run.id),
        attempt: 1,
        ciPassed: true,
        admissionPassed: true,
        inputFingerprint: 'sha256:' + 'e'.repeat(64),
        image: image + '@' + digest,
      })
      job('preview-' + id + '-amd64')
      job('preview-scan-' + id)
      artifact('preview-scan-' + id, {
        ['image-scan-' + id + '-receipt.json']: {
          schemaVersion: 'klicker.image-scan-receipt/v1',
          artifact: {
            image: image + '@' + digest,
            digest,
            architecture: platform,
          },
          run: { id: '12', attempt: '1', gitSha: revision },
          scanner: { name: 'trivy' },
          policy: { failOn: ['HIGH', 'CRITICAL'], failOnUnfixed: false },
          reports: { findings: 'findings.json' },
        },
        'findings.json': {
          SchemaVersion: 2,
          Results: badScan
            ? [
                {
                  Vulnerabilities: [
                    {
                      Severity: 'HIGH',
                      FixedVersion: '2.0.0',
                      VulnerabilityID: 'TEST-001',
                      PkgName: 'example',
                    },
                  ],
                },
              ]
            : [],
        },
      })
    }
    job('preview-finalize')
    artifact('preview-images-' + envelope.correlation, {
      'preview-images.json': { receipts },
    })
  }
  return {
    configure,
    get dispatches() {
      return dispatches
    },
    run(command, args) {
      if (command === 'docker') {
        assert.deepEqual(args.slice(0, 3), ['buildx', 'imagetools', 'inspect'])
        return output({
          manifests: [{ platform: { os: 'linux', architecture: 'amd64' } }],
        })
      }
      if (command === 'unzip') {
        const archive = members.get(JSON.parse(readFileSync(args[1], 'utf8')))
        return output(archive[args[2]])
      }
      assert.equal(command, 'gh')
      if (args[0] === 'workflow') {
        assert.equal(cold, true)
        assert.equal(++dispatches, 1)
        assert.deepEqual(args.slice(0, 3), [
          'workflow',
          'run',
          WORKFLOW_PATH.split('/').at(-1),
        ])
        assert.ok(args.includes('correlationId=' + expected.correlation))
        assert.ok(args.includes('sourceSha=' + expected.request.revision))
        assert.ok(
          args.includes(
            'targets=' + expected.request.targets.map((r) => r.target).join(',')
          )
        )
        return output({})
      }
      assert.deepEqual(args.slice(0, 3), ['api', '--method', 'GET'])
      const path = args[3].split('?')[0]
      if (path.endsWith('/commits/control')) return output({ sha: control })
      if (path.endsWith('/contents/' + WORKFLOW_PATH))
        return {
          stdout: readFileSync(
            new URL('../../../' + WORKFLOW_PATH, import.meta.url)
          ),
        }
      if (path.endsWith('/check-runs')) return output({ check_runs: checks })
      if (path.endsWith('/actions/runs'))
        return output({ workflow_runs: cold && !dispatches ? [] : [run] })
      if (path.endsWith('/runs')) return output({ workflow_runs: [] })
      if (path.endsWith('/jobs')) return output({ jobs })
      if (path.endsWith('/artifacts')) return output({ artifacts })
      if (path.endsWith('/zip')) return output(Number(path.split('/').at(-2)))
      throw new Error('Unexpected synthetic image operation')
    },
  }
}
