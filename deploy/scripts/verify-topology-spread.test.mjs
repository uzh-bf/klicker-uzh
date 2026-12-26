// Negative cases for the chart's topology-spread verification. They prove the
// assertions in verify-topology-spread.mjs fail on a wrong selector, a missing
// zone constraint, a wrong scheduling policy, an unlisted workload, or a
// workload of another kind, and that the structural absence check ignores the
// field name inside string data.
import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  evaluateSpreadContract,
  evaluateValuesContract,
  expectedSpread,
  expectedStagingSpread,
  findRenderedSpreadFields,
  findUnlistedSpreadFields,
  inspectRenderedDeployments,
} from './verify-topology-spread.mjs'

const zoneKey = 'topology.kubernetes.io/zone'
const hostnameKey = 'kubernetes.io/hostname'
const spreadFieldName = 'topologySpreadConstraints'

const spreadConstraint = (component, topologyKey, overrides = {}) => ({
  maxSkew: 1,
  topologyKey,
  whenUnsatisfiable: 'ScheduleAnyway',
  labelSelector: {
    matchLabels: { 'app.kubernetes.io/component': component },
  },
  ...overrides,
})

const spreadConstraints = (component) => [
  spreadConstraint(component, zoneKey),
  spreadConstraint(component, hostnameKey),
]

const hardHostnameConstraint = (component, overrides = {}) =>
  spreadConstraint(component, hostnameKey, {
    whenUnsatisfiable: 'DoNotSchedule',
    minDomains: 2,
    matchLabelKeys: ['pod-template-hash'],
    ...overrides,
  })

const deployment = (component, constraints) => ({
  kind: 'Deployment',
  metadata: { name: `app-klicker-${component}` },
  spec: {
    template: {
      metadata: { labels: { 'app.kubernetes.io/component': component } },
      spec:
        constraints === undefined
          ? {}
          : { topologySpreadConstraints: constraints },
    },
  },
})

// The Deployment of one contract entry. A tiered entry, such as the PWA burst
// tier, carries its tier pod label and names the tier in its selectors.
const contractDeployment = ({ component, tier, hardHostname }) => {
  if (hardHostname) {
    return deployment(component, [
      spreadConstraint(component, zoneKey),
      hardHostnameConstraint(component),
    ])
  }
  if (tier === undefined) {
    return deployment(component, spreadConstraints(component))
  }
  const tierDeployment = deployment(
    component,
    [zoneKey, hostnameKey].map((topologyKey) =>
      spreadConstraint(component, topologyKey, {
        labelSelector: {
          matchLabels: {
            'app.kubernetes.io/component': component,
            'klicker.uzh.ch/tier': tier,
          },
        },
      })
    )
  )
  tierDeployment.metadata.name = `app-klicker-${component}-${tier}`
  tierDeployment.spec.template.metadata.labels['klicker.uzh.ch/tier'] = tier
  return tierDeployment
}

// The production render this check must accept: every expected workload with
// the zone and hostname constraints the chart is meant to forward.
const renderedContract = () => expectedSpread.map(contractDeployment)

const withConstraints = (documents, component, constraints) =>
  documents.map((document) =>
    document.metadata.name === `app-klicker-${component}`
      ? deployment(component, constraints)
      : document
  )

const failuresFor = (documents) =>
  evaluateSpreadContract(inspectRenderedDeployments(documents))

// The production values that own a spread field, built from the same
// paths the chart reads. A nested entry per values path keeps the fixture
// independent of the render.
const valuesEntry = (valuesPath, component) =>
  valuesPath.split('.').reduceRight((nested, key) => ({ [key]: nested }), {
    [spreadFieldName]: spreadConstraints(component),
  })

const mergeValues = (entries) =>
  entries.reduce((merged, entry) => {
    const result = merged
    for (const [key, value] of Object.entries(entry)) {
      result[key] =
        value && typeof value === 'object' && !Array.isArray(value)
          ? mergeValues([result[key] ?? {}, value])
          : value
    }
    return result
  }, {})

const productionValues = mergeValues(
  expectedSpread.map((entry) => valuesEntry(entry.valuesPath, entry.component))
)

describe('topology spread contract', () => {
  it('accepts the complete production contract', () => {
    assert.deepEqual(failuresFor(renderedContract()), [])
  })

  it('rejects a constraint that selects another workload', () => {
    const failures = failuresFor(
      withConstraints(renderedContract(), 'frontend-assessment', [
        spreadConstraint('frontend-pwa-assessment', zoneKey),
        spreadConstraint('frontend-pwa-assessment', hostnameKey),
      ])
    )
    assert.ok(
      failures.some(
        (failure) =>
          failure.includes('frontend-assessment') &&
          failure.includes(zoneKey) &&
          failure.includes('selects "frontend-pwa-assessment"')
      ),
      `unexpected failures: ${failures.join(' | ')}`
    )
  })

  it('rejects a missing zone constraint', () => {
    const failures = failuresFor(
      withConstraints(renderedContract(), 'frontend-assessment', [
        spreadConstraint('frontend-assessment', hostnameKey),
      ])
    )
    assert.ok(
      failures.some(
        (failure) =>
          failure.includes('frontend-assessment') &&
          failure.includes(
            `expected exactly one ${zoneKey} constraint, found 0`
          )
      ),
      `unexpected failures: ${failures.join(' | ')}`
    )
  })

  it('rejects a hard zone policy', () => {
    const failures = failuresFor(
      withConstraints(renderedContract(), 'backend-assessment', [
        spreadConstraint('backend-assessment', zoneKey, {
          whenUnsatisfiable: 'DoNotSchedule',
        }),
        hardHostnameConstraint('backend-assessment'),
      ])
    )
    assert.ok(
      failures.some(
        (failure) =>
          failure.includes('backend-assessment') &&
          failure.includes('whenUnsatisfiable "DoNotSchedule"') &&
          failure.includes('expected ScheduleAnyway')
      ),
      `unexpected failures: ${failures.join(' | ')}`
    )
  })

  it('rejects a hard hostname policy outside the assessment workloads', () => {
    const failures = failuresFor(
      withConstraints(renderedContract(), 'mcp-student', [
        spreadConstraint('mcp-student', zoneKey),
        hardHostnameConstraint('mcp-student'),
      ])
    )
    assert.equal(failures.length, 1, failures.join(' | '))
    assert.match(failures[0], /mcp-student.*expected ScheduleAnyway/)
  })

  for (const [name, overrides, expected] of [
    ['policy', { whenUnsatisfiable: 'ScheduleAnyway' }, /DoNotSchedule/],
    ['minDomains', { minDomains: undefined }, /minDomains/],
    ['matchLabelKeys', { matchLabelKeys: undefined }, /matchLabelKeys/],
    ['nodeTaintsPolicy', { nodeTaintsPolicy: 'Honor' }, /nodeTaintsPolicy/],
  ]) {
    it(`rejects a weakened assessment hostname rule: ${name}`, () => {
      const failures = failuresFor(
        withConstraints(renderedContract(), 'backend-assessment', [
          spreadConstraint('backend-assessment', zoneKey),
          hardHostnameConstraint('backend-assessment', overrides),
        ])
      )
      assert.equal(failures.length, 1, failures.join(' | '))
      assert.match(failures[0], expected)
    })
  }

  it('rejects a maxSkew other than one', () => {
    const failures = failuresFor(
      withConstraints(renderedContract(), 'mcp-student', [
        spreadConstraint('mcp-student', zoneKey, { maxSkew: 2 }),
        spreadConstraint('mcp-student', hostnameKey),
      ])
    )
    assert.ok(
      failures.some(
        (failure) =>
          failure.includes('mcp-student') &&
          failure.includes('maxSkew 2, expected 1')
      ),
      `unexpected failures: ${failures.join(' | ')}`
    )
  })

  it('rejects a workload whose values never reach the pod spec', () => {
    const failures = failuresFor(
      withConstraints(renderedContract(), 'hatchet-worker-general', undefined)
    )
    assert.ok(
      failures.some(
        (failure) =>
          failure.includes('hatchet-worker-general') &&
          failure.includes('forwards no topologySpreadConstraints') &&
          failure.includes('hatchet.workers.general stays inert')
      ),
      `unexpected failures: ${failures.join(' | ')}`
    )
  })

  it('rejects a workload that is missing from the render', () => {
    const failures = failuresFor(
      renderedContract().filter(
        (document) =>
          document.metadata.name !== 'app-klicker-backend-assessment'
      )
    )
    assert.ok(
      failures.some(
        (failure) =>
          failure.includes('backend-assessment') &&
          failure.includes('no Deployment carries these pod labels')
      ),
      `unexpected failures: ${failures.join(' | ')}`
    )
  })

  it('rejects constraints on a workload outside the contract', () => {
    const failures = failuresFor([
      ...renderedContract(),
      deployment('chat', spreadConstraints('chat')),
    ])
    assert.ok(
      failures.some(
        (failure) =>
          failure.includes('chat') &&
          failure.includes('although the expected contract does not cover')
      ),
      `unexpected failures: ${failures.join(' | ')}`
    )
  })

  it('rejects an empty spread field on a workload outside the contract', () => {
    const failures = failuresFor([
      ...renderedContract(),
      deployment('chat', []),
    ])
    assert.ok(
      failures.some(
        (failure) =>
          failure.includes('chat') &&
          failure.includes('renders topologySpreadConstraints (0 constraints)')
      ),
      `unexpected failures: ${failures.join(' | ')}`
    )
  })

  it('rejects constraints on a pod template without a component label', () => {
    const labelled = deployment('chat', spreadConstraints('chat'))
    const failures = failuresFor([
      ...renderedContract(),
      {
        ...labelled,
        metadata: { name: 'app-klicker-unlabelled' },
        spec: {
          template: {
            metadata: { labels: {} },
            spec: labelled.spec.template.spec,
          },
        },
      },
    ])
    assert.ok(
      failures.some(
        (failure) =>
          failure.includes('app-klicker-unlabelled') &&
          failure.includes('without an app.kubernetes.io/component pod label')
      ),
      `unexpected failures: ${failures.join(' | ')}`
    )
  })
})

describe('staging burst spread contract', () => {
  const burstConstraints = (tier) =>
    [zoneKey, hostnameKey].map((topologyKey) =>
      spreadConstraint('frontend-pwa', topologyKey, {
        labelSelector: {
          matchLabels: {
            'app.kubernetes.io/component': 'frontend-pwa',
            'klicker.uzh.ch/tier': tier,
          },
        },
      })
    )
  // The staging render: a baseline PWA Deployment without a tier label next
  // to the burst Deployment, which carries the burst tier pod label.
  const pwaDeployments = ({ baseline, burst }) => {
    const burstDeployment = deployment('frontend-pwa', burst)
    burstDeployment.metadata.name = 'app-klicker-frontend-pwa-burst'
    burstDeployment.spec.template.metadata.labels['klicker.uzh.ch/tier'] =
      'burst'
    return [deployment('frontend-pwa', baseline), burstDeployment]
  }
  const stagingFailures = (documents) =>
    evaluateSpreadContract(
      inspectRenderedDeployments(documents),
      expectedStagingSpread,
      'staging'
    )

  it('accepts burst constraints on the burst Deployment', () => {
    assert.deepEqual(
      stagingFailures(pwaDeployments({ burst: burstConstraints('burst') })),
      []
    )
  })

  it('rejects burst constraints that would count baseline pods', () => {
    const failures = stagingFailures(
      pwaDeployments({ burst: burstConstraints(undefined) })
    )
    assert.ok(
      failures.some((failure) => failure.includes('expected "burst"')),
      `unexpected failures: ${failures.join(' | ')}`
    )
  })

  it('rejects burst constraints on the baseline Deployment', () => {
    const failures = stagingFailures(
      pwaDeployments({ baseline: burstConstraints('burst') })
    )
    assert.ok(
      failures.some((failure) =>
        failure.includes(
          'frontend-pwa (burst tier): the staging render forwards no'
        )
      ),
      `unexpected failures: ${failures.join(' | ')}`
    )
    assert.ok(
      failures.some(
        (failure) =>
          failure.startsWith('frontend-pwa: renders') &&
          failure.includes('does not cover this workload')
      ),
      `unexpected failures: ${failures.join(' | ')}`
    )
  })
})

describe('production tier selectors', () => {
  it('rejects a production selector that names a tier', () => {
    const failures = evaluateSpreadContract(
      inspectRenderedDeployments(
        withConstraints(renderedContract(), 'mcp-student', [
          spreadConstraint('mcp-student', zoneKey),
          spreadConstraint('mcp-student', hostnameKey, {
            labelSelector: {
              matchLabels: {
                'app.kubernetes.io/component': 'mcp-student',
                'klicker.uzh.ch/tier': 'burst',
              },
            },
          }),
        ])
      )
    )
    assert.ok(
      failures.some(
        (failure) =>
          failure.startsWith('mcp-student:') &&
          failure.includes('expected undefined')
      ),
      `unexpected failures: ${failures.join(' | ')}`
    )
  })
})

describe('production values contract membership', () => {
  it('accepts the values paths the contract covers', () => {
    assert.deepEqual(evaluateValuesContract(productionValues), [])
  })

  it('rejects a contract that drops a workload the values still define', () => {
    const failures = evaluateValuesContract(
      productionValues,
      expectedSpread.filter(
        (entry) => entry.component !== 'hatchet-worker-general'
      )
    )
    assert.ok(
      failures.some(
        (failure) =>
          failure.includes(
            'hatchet.workers.general.topologySpreadConstraints'
          ) && failure.includes('the expected contract does not cover')
      ),
      `unexpected failures: ${failures.join(' | ')}`
    )
  })

  it('rejects a values entry that no contract entry claims', () => {
    const failures = evaluateValuesContract({
      ...productionValues,
      chat: { [spreadFieldName]: spreadConstraints('chat') },
    })
    assert.ok(
      failures.some(
        (failure) =>
          failure.includes('chat.topologySpreadConstraints') &&
          failure.includes('the expected contract does not cover')
      ),
      `unexpected failures: ${failures.join(' | ')}`
    )
  })

  it('rejects a contract entry the values no longer define', () => {
    const { mcpLecturer, ...withoutLecturer } = productionValues
    const failures = evaluateValuesContract(withoutLecturer)
    assert.ok(
      failures.some(
        (failure) =>
          failure.includes('mcpLecturer') &&
          failure.includes('the contract entry is stale')
      ),
      `unexpected failures: ${failures.join(' | ')}`
    )
  })
})

describe('spread field absence in a render', () => {
  it('reports a rendered spread field with its resource identity', () => {
    const fields = findRenderedSpreadFields([
      deployment('chat', spreadConstraints('chat')),
    ])
    assert.deepEqual(fields, [
      {
        kind: 'Deployment',
        name: 'app-klicker-chat',
        path: '$.spec.template.spec.topologySpreadConstraints',
      },
    ])
  })

  it('ignores the field name inside string data', () => {
    const fields = findRenderedSpreadFields([
      {
        kind: 'ConfigMap',
        metadata: { name: 'app-klicker-global' },
        data: {
          NOTE: 'topologySpreadConstraints stay empty unless the values define them',
        },
      },
    ])
    assert.deepEqual(fields, [])
  })

  it('reports no field for a render without spread constraints', () => {
    assert.deepEqual(
      findRenderedSpreadFields([
        deployment('chat', undefined),
        deployment('frontend-assessment', undefined),
      ]),
      []
    )
  })
})

describe('production spread field scope', () => {
  it('accepts the field on the contract Deployments', () => {
    assert.deepEqual(findUnlistedSpreadFields(renderedContract()), [])
  })

  it('rejects the field on a workload of another kind', () => {
    const failures = findUnlistedSpreadFields([
      ...renderedContract(),
      {
        kind: 'Job',
        metadata: { name: 'app-klicker-migrate' },
        spec: {
          template: {
            spec: { topologySpreadConstraints: spreadConstraints('migrate') },
          },
        },
      },
    ])
    assert.ok(
      failures.some(
        (failure) =>
          failure.includes('Job app-klicker-migrate') &&
          failure.includes('$.spec.template.spec.topologySpreadConstraints') &&
          failure.includes('covers only Deployment pod specs')
      ),
      `unexpected failures: ${failures.join(' | ')}`
    )
  })

  it('rejects the field nested outside the pod spec of a Deployment', () => {
    const labelled = deployment('chat', spreadConstraints('chat'))
    const failures = findUnlistedSpreadFields([
      {
        ...labelled,
        spec: {
          topologySpreadConstraints:
            labelled.spec.template.spec.topologySpreadConstraints,
          template: labelled.spec.template,
        },
      },
    ])
    assert.ok(
      failures.some(
        (failure) =>
          failure.includes('Deployment app-klicker-chat') &&
          failure.includes('$.spec.topologySpreadConstraints') &&
          failure.includes('covers only Deployment pod specs')
      ),
      `unexpected failures: ${failures.join(' | ')}`
    )
  })
})
