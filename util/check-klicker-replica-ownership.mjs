import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

import { parseAllDocuments } from 'yaml'

const chartPath = 'deploy/charts/klicker-uzh-v3'

const environments = [
  {
    name: 'base',
    namespace: 'klicker-base',
    values: null,
  },
  {
    name: 'stg',
    namespace: 'stg-klicker',
    values: 'deploy/env-uzh-stg/values.yaml',
  },
  {
    name: 'prd',
    namespace: 'prd-klicker',
    values: 'deploy/env-uzh-prd/values.yaml',
  },
]

const hpaEnvironment = {
  name: 'hpa',
  namespace: 'klicker-hpa',
  values: null,
  overrides: [
    'frontendPWA.autoscaling.enabled=true',
    'frontendManage.autoscaling.enabled=true',
    'backendGraphql.autoscaling.enabled=true',
  ],
}

const burstEnvironment = {
  name: 'burst',
  namespace: 'klicker-burst',
  values: null,
  overrides: ['frontendPWA.burst.enabled=true'],
}

const fullname = 'klicker-klicker-uzh-v2'
const pwaDeploymentName = `${fullname}-frontend-pwa`
const pwaBurstDeploymentName = `${fullname}-frontend-pwa-burst`
const tierLabel = 'klicker.uzh.ch/tier'
const componentLabel = 'app.kubernetes.io/component'

const spotTolerations = [
  { key: 'asyncspot', value: 'reserved' },
  { key: 'kubernetes.azure.com/scalesetpriority', value: 'spot' },
]

// Deployments whose replicas a scaler owns, per render environment. Each entry
// mirrors an exact `/spec/replicas` ignoreDifferences entry that the Argo CD
// Application for that render must carry; the infrastructure repository owns
// those Applications. The live stg and prd Applications carry the PWA burst
// entry.
const expectedArgoReplicaExceptions = {
  base: [],
  stg: [pwaBurstDeploymentName],
  prd: [pwaBurstDeploymentName],
  hpa: [
    `${fullname}-backend-graphql`,
    `${fullname}-frontend-manage`,
    pwaDeploymentName,
  ],
  burst: [pwaBurstDeploymentName],
}

function renderChart({ namespace, values, overrides = [] }) {
  const args = ['template', 'klicker', chartPath, '--namespace', namespace]

  if (values) {
    args.push('--values', values)
  }

  for (const override of overrides) {
    args.push('--set', override)
  }

  return execFileSync('helm', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
}

function parseManifest(rendered, source) {
  return parseAllDocuments(rendered).flatMap((document) => {
    assert.equal(
      document.errors.length,
      0,
      `${source}: Helm output contains invalid YAML`
    )

    const resource = document.toJSON()
    return resource ? [resource] : []
  })
}

function resourceKey(resource, fallbackNamespace) {
  const namespace = resource.metadata?.namespace ?? fallbackNamespace
  const name = resource.metadata?.name

  assert.ok(name, 'Rendered resource is missing metadata.name')
  return `${namespace}/${name}`
}

function scalerTargetKey(resource, fallbackNamespace) {
  const target = resource.spec?.scaleTargetRef
  const targetKind =
    target?.kind ??
    (resource.kind === 'ScaledObject' ? 'Deployment' : undefined)

  assert.equal(
    targetKind,
    'Deployment',
    `${resource.kind} ${resourceKey(resource, fallbackNamespace)} must target a Deployment`
  )
  assert.ok(
    target.name,
    `${resource.kind} ${resourceKey(resource, fallbackNamespace)} is missing a target name`
  )

  const namespace = resource.metadata?.namespace ?? fallbackNamespace
  return `${namespace}/${target.name}`
}

function assertReplicaOwnership(resources, source, expectedDeploymentCount) {
  const deployments = resources.filter(({ kind }) => kind === 'Deployment')
  assert.equal(
    deployments.length,
    expectedDeploymentCount,
    `${source}: expected ${expectedDeploymentCount} Deployments, found ${deployments.length}`
  )

  const owners = new Map(
    deployments.map((deployment) => [
      resourceKey(deployment, source),
      {
        deployment,
        scalers: [],
      },
    ])
  )

  const scalers = resources.filter(({ kind }) =>
    ['HorizontalPodAutoscaler', 'ScaledObject'].includes(kind)
  )

  for (const scaler of scalers) {
    const targetKey = scalerTargetKey(scaler, source)
    const owner = owners.get(targetKey)

    assert.ok(
      owner,
      `${source}: ${scaler.kind} targets unknown Deployment ${targetKey}`
    )
    owner.scalers.push(scaler)
  }

  for (const [key, { deployment, scalers: deploymentScalers }] of owners) {
    const hasStaticOwner = Object.hasOwn(deployment.spec ?? {}, 'replicas')
    const ownerCount = Number(hasStaticOwner) + deploymentScalers.length

    assert.equal(
      ownerCount,
      1,
      `${source}: Deployment ${key} has ${ownerCount} replica owners`
    )
  }
}

function assertHpaSchema(resources, source) {
  const hpas = resources.filter(
    ({ kind }) => kind === 'HorizontalPodAutoscaler'
  )
  const deployments = resources.filter(({ kind }) => kind === 'Deployment')

  assert.equal(hpas.length, 3, `${source}: expected three HPAs`)

  const targetKeys = hpas.map((hpaResource) =>
    scalerTargetKey(hpaResource, source)
  )
  assert.equal(
    new Set(targetKeys).size,
    hpas.length,
    `${source}: HPA targets must be unique`
  )

  for (const hpaResource of hpas) {
    assert.equal(
      hpaResource.apiVersion,
      'autoscaling/v2',
      `${source}: HPA ${resourceKey(hpaResource, source)} must use autoscaling/v2`
    )

    const metrics = hpaResource.spec?.metrics ?? []
    assert.equal(
      metrics.length,
      1,
      `${source}: HPA ${resourceKey(hpaResource, source)} must have exactly one metric`
    )
    assert.deepEqual(
      new Set(metrics.map((metric) => metric.resource?.name)),
      new Set(['cpu']),
      `${source}: HPA ${resourceKey(hpaResource, source)} must target CPU only`
    )

    for (const metric of metrics) {
      assert.equal(
        metric.type,
        'Resource',
        `${source}: HPA metrics must use Resource targets`
      )
      assert.equal(
        metric.resource?.target?.type,
        'Utilization',
        `${source}: HPA resource targets must use Utilization`
      )
      assert.equal(
        typeof metric.resource?.target?.averageUtilization,
        'number',
        `${source}: HPA resource targets need averageUtilization`
      )
      assert.equal(
        Object.hasOwn(metric.resource ?? {}, 'targetAverageUtilization'),
        false,
        `${source}: HPA output contains targetAverageUtilization`
      )
    }
  }

  const autoscaledDeployments = deployments
    .filter(
      (deploymentResource) =>
        !Object.hasOwn(deploymentResource.spec ?? {}, 'replicas')
    )
    .map((deploymentResource) => resourceKey(deploymentResource, source))
    .sort()

  assert.deepEqual(
    targetKeys.sort(),
    autoscaledDeployments,
    `${source}: HPA targets must be exactly the Deployments without replicas`
  )
}

function assertArgoReplicaExceptions(resources, source) {
  const scaledDeployments = resources
    .filter(({ kind }) =>
      ['HorizontalPodAutoscaler', 'ScaledObject'].includes(kind)
    )
    .map((scaler) => scalerTargetKey(scaler, source).split('/')[1])
    .sort()

  assert.deepEqual(
    scaledDeployments,
    expectedArgoReplicaExceptions[source],
    `${source}: scaler targets must match the expected Argo replica exceptions`
  )
}

function hasSpotToleration(podSpec, { key, value }) {
  return (podSpec?.tolerations ?? []).some(
    (toleration) =>
      toleration.key === key &&
      toleration.operator === 'Equal' &&
      toleration.value === value &&
      toleration.effect === 'NoSchedule'
  )
}

function selectorMatches(selector, labels) {
  const matchLabels = Object.entries(selector?.matchLabels ?? {}).every(
    ([key, value]) => labels?.[key] === value
  )
  const matchExpressions = (selector?.matchExpressions ?? []).every(
    ({ key, operator, values = [] }) => {
      const present = Object.hasOwn(labels ?? {}, key)
      switch (operator) {
        case 'In':
          return present && values.includes(labels[key])
        case 'NotIn':
          return !present || !values.includes(labels[key])
        case 'Exists':
          return present
        case 'DoesNotExist':
          return !present
        default:
          throw new Error(`unsupported selector operator ${operator}`)
      }
    }
  )
  return matchLabels && matchExpressions
}

function assertPwaBurstTier(resources, source) {
  const deployments = resources.filter(({ kind }) => kind === 'Deployment')
  const burst = deployments.find(
    ({ metadata }) => metadata?.name === pwaBurstDeploymentName
  )
  const baseline = deployments.find(
    ({ metadata }) => metadata?.name === pwaDeploymentName
  )

  assert.ok(burst, `${source}: expected the PWA burst Deployment`)
  assert.ok(baseline, `${source}: expected the baseline PWA Deployment`)

  assert.equal(
    Object.hasOwn(burst.spec ?? {}, 'replicas'),
    false,
    `${source}: PWA burst Deployment must not set replicas`
  )

  for (const [labelSource, labels] of [
    ['selector', burst.spec?.selector?.matchLabels],
    ['pod template', burst.spec?.template?.metadata?.labels],
  ]) {
    assert.equal(
      labels?.[tierLabel],
      'burst',
      `${source}: PWA burst ${labelSource} labels must carry the burst tier`
    )
    assert.equal(
      labels?.[componentLabel],
      'frontend-pwa',
      `${source}: PWA burst ${labelSource} labels must carry the frontend-pwa component`
    )
  }

  const burstPodSpec = burst.spec?.template?.spec
  for (const toleration of spotTolerations) {
    assert.ok(
      hasSpotToleration(burstPodSpec, toleration),
      `${source}: PWA burst pods must tolerate ${toleration.key}=${toleration.value}:NoSchedule`
    )
  }

  const requiredTerms =
    burstPodSpec?.affinity?.nodeAffinity
      ?.requiredDuringSchedulingIgnoredDuringExecution?.nodeSelectorTerms ?? []
  assert.deepEqual(
    requiredTerms,
    [
      {
        matchExpressions: [
          {
            key: 'kubernetes.azure.com/scalesetpriority',
            operator: 'In',
            values: ['spot'],
          },
        ],
      },
    ],
    `${source}: PWA burst pods must require spot nodes`
  )

  const burstScalers = resources.filter(
    (resource) =>
      ['HorizontalPodAutoscaler', 'ScaledObject'].includes(resource.kind) &&
      resource.spec?.scaleTargetRef?.name === pwaBurstDeploymentName
  )
  assert.equal(
    burstScalers.length,
    1,
    `${source}: expected exactly one scaler for the PWA burst Deployment`
  )
  assert.equal(
    burstScalers[0].kind,
    'HorizontalPodAutoscaler',
    `${source}: the PWA burst Deployment must be scaled by an HPA`
  )

  assert.ok(
    Object.hasOwn(baseline.spec ?? {}, 'replicas'),
    `${source}: baseline PWA Deployment must keep static replicas`
  )
  for (const toleration of spotTolerations) {
    assert.equal(
      hasSpotToleration(baseline.spec?.template?.spec, toleration),
      false,
      `${source}: baseline PWA pods must not tolerate ${toleration.key}`
    )
  }

  // The eviction API rejects pods that match more than one budget, so each
  // tier needs exactly one, and the burst budget must still permit evictions
  // so a single burst pod cannot pin its spot node during a drain.
  const disruptionBudgets = resources.filter(
    ({ kind }) => kind === 'PodDisruptionBudget'
  )
  for (const [tier, deployment] of [
    ['baseline', baseline],
    ['burst', burst],
  ]) {
    const podLabels = deployment.spec?.template?.metadata?.labels
    const matching = disruptionBudgets.filter((budget) =>
      selectorMatches(budget.spec?.selector, podLabels)
    )
    assert.equal(
      matching.length,
      1,
      `${source}: PWA ${tier} pods must match exactly one PodDisruptionBudget`
    )
    if (tier === 'burst') {
      assert.equal(
        matching[0].spec?.maxUnavailable,
        1,
        `${source}: PWA burst PodDisruptionBudget must set maxUnavailable to 1`
      )
    }
  }
}

function assertStaticLti(resources, source, expectedReplicas) {
  const ltiDeployments = resources.filter(
    (resource) =>
      resource.kind === 'Deployment' &&
      resource.metadata?.labels?.['app.kubernetes.io/component'] === 'lti'
  )

  assert.equal(
    ltiDeployments.length,
    1,
    `${source}: expected one LTI Deployment`
  )

  const ltiDeployment = ltiDeployments[0]
  assert.equal(
    ltiDeployment.spec?.replicas,
    expectedReplicas,
    `${source}: LTI must be a static Deployment with ${expectedReplicas} replicas`
  )
}

function assertStaticAdaptiveEngine(resources, source, expectedReplicas) {
  const engines = resources.filter(
    (resource) =>
      resource.kind === 'Deployment' &&
      resource.metadata?.labels?.['app.kubernetes.io/component'] ===
        'adaptive-engine'
  )

  if (expectedReplicas === null) {
    assert.equal(
      engines.length,
      0,
      `${source}: the adaptive engine must stay disabled`
    )
    return
  }

  assert.equal(
    engines.length,
    1,
    `${source}: expected one adaptive engine Deployment`
  )
  assert.equal(
    engines[0].spec?.replicas,
    expectedReplicas,
    `${source}: the adaptive engine must be a static Deployment with ${expectedReplicas} replicas`
  )
}

function assertWorkerDisruptionBudgets(resources, source, expectedBudgets) {
  const disruptionBudgets = resources.filter(
    ({ kind }) => kind === 'PodDisruptionBudget'
  )

  for (const [component, expectedMinAvailable] of Object.entries(
    expectedBudgets
  )) {
    const matchingBudgets = disruptionBudgets.filter(
      (resource) =>
        resource.metadata?.labels?.['app.kubernetes.io/component'] === component
    )

    assert.equal(
      matchingBudgets.length,
      1,
      `${source}: expected one PodDisruptionBudget for ${component}`
    )
    assert.equal(
      matchingBudgets[0].spec?.minAvailable,
      expectedMinAvailable,
      `${source}: ${component} PodDisruptionBudget must set minAvailable to ${expectedMinAvailable}`
    )
  }
}

// The exam chat reuses the regular chat's secret and ConfigMap, then applies
// its own overlay last, so the overlay's mode flag and public URLs win.
function assertAssessmentChatContract(resources, source) {
  const deployment = resources.find(
    (resource) =>
      resource.kind === 'Deployment' &&
      resource.metadata?.labels?.[componentLabel] === 'chat-assessment'
  )
  assert.ok(deployment, `${source}: expected a chat-assessment Deployment`)

  // An older image would serve a regular chat on the exam host.
  const chatDeployment = resources.find(
    (resource) =>
      resource.kind === 'Deployment' &&
      resource.metadata?.labels?.[componentLabel] === 'chat'
  )
  assert.ok(chatDeployment, `${source}: the chat Deployment is missing`)
  assert.equal(
    deployment.spec.template.spec.containers[0].image,
    chatDeployment.spec.template.spec.containers[0].image,
    `${source}: chat-assessment must run the regular chat image and tag`
  )

  const envFrom = deployment.spec.template.spec.containers[0].envFrom
  const suffixes = envFrom.map((entry) => {
    const name = entry.configMapRef?.name ?? entry.secretRef?.name
    assert.ok(
      name,
      `${source}: every envFrom entry must name a ConfigMap or Secret`
    )
    return name.slice(fullname.length + 1)
  })
  assert.deepEqual(
    suffixes.slice(0, 4),
    ['config-global', 'config-chat', 'config-chat-assessment', 'secret-chat'],
    `${source}: chat-assessment must load the overlay after config-chat`
  )
  assert.ok(
    envFrom.slice(4).every((entry) => !entry.configMapRef),
    `${source}: no ConfigMap may follow the chat-assessment overlay`
  )

  const overlay = resources.find(
    (resource) =>
      resource.kind === 'ConfigMap' &&
      resource.metadata?.name === `${fullname}-config-chat-assessment`
  )
  assert.equal(
    overlay?.data?.CHAT_ASSESSMENT_MODE,
    'true',
    `${source}: chat-assessment overlay must enable assessment mode`
  )
  assert.equal(
    overlay?.data?.ALLOWED_FRAME_ANCESTORS,
    "'self'",
    `${source}: the exam chat must not be frameable`
  )
  assert.ok(overlay?.data?.CHAT_PUBLIC_PWA_URL, `${source}: missing PWA URL`)
  assert.ok(overlay?.data?.CHAT_PUBLIC_URL, `${source}: missing chat URL`)
  assert.ok(
    deployment.spec.template.metadata.annotations['checksum/config-assessment'],
    `${source}: chat-assessment must checksum its overlay`
  )

  // The exam host is only reachable when its Ingress backend names a Service
  // that selects these pods on the port the Ingress targets.
  const service = resources.find(
    (resource) =>
      resource.kind === 'Service' &&
      resource.metadata?.name === `${fullname}-chat-assessment`
  )
  assert.equal(
    service?.spec?.selector?.[componentLabel],
    'chat-assessment',
    `${source}: expected a Service selecting the chat-assessment pods`
  )
  const ingress = resources.find(
    (resource) =>
      resource.kind === 'Ingress' &&
      resource.metadata?.name === `${fullname}-chat-assessment`
  )
  // The no-login page sends exam students to this origin, so it must be the
  // host the assessment PWA Ingress serves.
  const pwaIngress = resources.find(
    (resource) =>
      resource.kind === 'Ingress' &&
      resource.metadata?.name === `${fullname}-frontend-assessment`
  )
  const pwaHost = new URL(overlay.data.CHAT_PUBLIC_PWA_URL).host
  assert.ok(
    (pwaIngress?.spec?.rules ?? []).some((rule) => rule.host === pwaHost),
    `${source}: CHAT_PUBLIC_PWA_URL must be an assessment PWA host`
  )

  const publicHost = new URL(overlay.data.CHAT_PUBLIC_URL).host
  assert.ok(
    (ingress?.spec?.rules ?? []).some((rule) => rule.host === publicHost),
    `${source}: chat-assessment Ingress must serve ${publicHost}`
  )
  const backends = (ingress?.spec?.rules ?? []).flatMap((rule) =>
    rule.http.paths.map((path) => path.backend.service)
  )
  assert.ok(
    backends.length > 0,
    `${source}: expected a chat-assessment Ingress`
  )
  for (const backend of backends) {
    assert.equal(backend.name, service.metadata.name)
    assert.ok(
      service.spec.ports.some(({ port }) => port === backend.port.number),
      `${source}: Ingress port ${backend.port.number} is not on the Service`
    )
  }
}

function assertWorkerRuntimeContracts(resources, source) {
  const workerContracts = [
    {
      component: 'hatchet-worker-general',
      healthPort: 8001,
    },
    {
      component: 'hatchet-worker-response-processor',
      healthPort: 8002,
    },
    {
      component: 'hatchet-worker-response-processor-assessment',
      healthPort: 8003,
    },
  ]

  for (const { component, healthPort } of workerContracts) {
    const deployments = resources.filter(
      (resource) =>
        resource.kind === 'Deployment' &&
        resource.metadata?.labels?.['app.kubernetes.io/component'] === component
    )
    assert.equal(
      deployments.length,
      1,
      `${source}: expected one Deployment for ${component}`
    )

    const podSpec = deployments[0].spec?.template?.spec
    assert.equal(
      podSpec?.terminationGracePeriodSeconds,
      90,
      `${source}: ${component} must have a 90-second termination grace period`
    )

    const containers = (podSpec?.containers ?? []).filter(
      (container) => container.name === component
    )
    assert.equal(
      containers.length,
      1,
      `${source}: expected one ${component} container`
    )

    const container = containers[0]
    assert.deepEqual(
      container.ports,
      [{ name: 'http', containerPort: healthPort, protocol: 'TCP' }],
      `${source}: ${component} must expose health port ${healthPort} as http`
    )
    assert.deepEqual(
      container.livenessProbe?.httpGet,
      { path: '/healthz', port: 'http' },
      `${source}: ${component} must use /healthz for liveness`
    )
    assert.deepEqual(
      container.readinessProbe?.httpGet,
      { path: '/readyz', port: 'http' },
      `${source}: ${component} must use /readyz for readiness`
    )

    const configMaps = resources.filter(
      (resource) =>
        resource.kind === 'ConfigMap' &&
        resource.data?.HATCHET_WORKER_NAME === component
    )
    assert.equal(
      configMaps.length,
      1,
      `${source}: expected one ConfigMap for ${component}`
    )

    const configMap = configMaps[0]
    assert.equal(
      configMap.data?.HATCHET_WORKER_SLOTS,
      '100',
      `${source}: ${component} must have 100 non-durable slots`
    )
    assert.equal(
      configMap.data?.HATCHET_WORKER_DURABLE_SLOTS,
      '1000',
      `${source}: ${component} must have 1000 durable slots`
    )
    assert.equal(
      configMap.data?.HATCHET_WORKER_HEALTH_PORT,
      String(healthPort),
      `${source}: ${component} ConfigMap must use health port ${healthPort}`
    )
    assert.ok(
      (container.envFrom ?? []).some(
        (sourceReference) =>
          sourceReference.configMapRef?.name === configMap.metadata?.name
      ),
      `${source}: ${component} must load its worker ConfigMap`
    )
  }
}

function assertNoAutoscalingStanzas(values, source) {
  const allowedHpaWorkloads = new Set([
    'frontendPWA',
    'frontendManage',
    'backendGraphql',
    'mcpStudent',
    'mcpLecturer',
  ])
  const phantomOwners = []

  function visit(value, path = []) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return

    const workloadPath = path.join('.')
    if (
      Object.hasOwn(value, 'autoscaling') &&
      !allowedHpaWorkloads.has(workloadPath)
    ) {
      phantomOwners.push(workloadPath)
    }

    for (const [name, nestedValue] of Object.entries(value)) {
      if (name !== 'autoscaling') {
        visit(nestedValue, [...path, name])
      }
    }
  }

  visit(values)

  assert.deepEqual(
    phantomOwners,
    [],
    `${source}: values contain phantom autoscaling stanzas on non-autoscaled workloads`
  )
}

function deployment(name, replicas) {
  return {
    apiVersion: 'apps/v1',
    kind: 'Deployment',
    metadata: { name },
    ...(replicas === undefined ? {} : { spec: { replicas } }),
  }
}

function hpa(name, targetName) {
  return {
    apiVersion: 'autoscaling/v2',
    kind: 'HorizontalPodAutoscaler',
    metadata: { name },
    spec: {
      scaleTargetRef: {
        apiVersion: 'apps/v1',
        kind: 'Deployment',
        name: targetName,
      },
    },
  }
}

function assertNegativeFixtures() {
  assert.throws(
    () => assertReplicaOwnership([deployment('ownerless')], 'zero-owner', 1),
    /zero-owner: Deployment .* has 0 replica owners/
  )
  assert.throws(
    () =>
      assertReplicaOwnership(
        [deployment('dual-owned', 1), hpa('dual-owned-hpa', 'dual-owned')],
        'dual-owner',
        1
      ),
    /dual-owner: Deployment .* has 2 replica owners/
  )
  assert.throws(
    () =>
      assertReplicaOwnership(
        [
          deployment('duplicate-owned'),
          hpa('duplicate-hpa-a', 'duplicate-owned'),
          hpa('duplicate-hpa-b', 'duplicate-owned'),
        ],
        'duplicate-owner',
        1
      ),
    /duplicate-owner: Deployment .* has 2 replica owners/
  )
  assert.throws(
    () =>
      assertNoAutoscalingStanzas(
        {
          assessment: {
            frontendPWA: { autoscaling: { enabled: true } },
          },
        },
        'nested-phantom'
      ),
    /nested-phantom: values contain phantom autoscaling stanzas.*assessment\.frontendPWA/s
  )

  for (const workload of ['frontendPWA', 'frontendManage', 'backendGraphql']) {
    assert.throws(
      () =>
        renderChart({
          namespace: 'invalid-hpa',
          values: null,
          overrides: [
            `${workload}.autoscaling.enabled=true`,
            `${workload}.autoscaling.targetCPUUtilizationPercentage=0`,
          ],
        }),
      new RegExp(
        `${workload}\\.autoscaling\\.targetCPUUtilizationPercentage must be greater than zero`
      )
    )
  }

  for (const [overrides, message] of [
    [
      ['frontendPWA.autoscaling.enabled=true'],
      /frontendPWA\.burst\.enabled cannot be combined with frontendPWA\.autoscaling\.enabled/,
    ],
    [
      ['frontendPWA.burst.targetCPUUtilizationPercentage=0'],
      /frontendPWA\.burst\.targetCPUUtilizationPercentage must be greater than zero/,
    ],
    [
      ['frontendPWA.burst.minReplicas=0'],
      /frontendPWA\.burst\.minReplicas must be at least 1/,
    ],
    [
      ['frontendPWA.burst.minReplicas=3', 'frontendPWA.burst.maxReplicas=2'],
      /frontendPWA\.burst\.maxReplicas must be greater than or equal to frontendPWA\.burst\.minReplicas/,
    ],
  ]) {
    assert.throws(
      () =>
        renderChart({
          namespace: 'invalid-burst',
          values: null,
          overrides: ['frontendPWA.burst.enabled=true', ...overrides],
        }),
      message
    )
  }
}

for (const environment of environments) {
  const resources = parseManifest(renderChart(environment), environment.name)
  assertReplicaOwnership(
    resources,
    environment.name,
    // Enabling assessmentAudit adds the audit dispatcher Deployment alongside
    // the 17 shared application ones; retiring the media-policy worker left no
    // further audit Deployment. Staging also enables the audit sealer and runs
    // the adaptive engine Deployment, which owns its replicas statically, the
    // frontend PWA burst tier, the two release asset Deployments, and the
    // assessment chat. Production runs the assessment chat as well.
    { base: 17, stg: 24, prd: 21 }[environment.name]
  )
  if (['stg', 'prd'].includes(environment.name)) {
    assertPwaBurstTier(resources, environment.name)
  }
  assertStaticLti(
    resources,
    environment.name,
    { base: 2, stg: 1, prd: 2 }[environment.name]
  )
  assertStaticAdaptiveEngine(
    resources,
    environment.name,
    // Staging spreads engine bursts over two pods; one pod computes at most
    // four requests at once.
    { base: null, stg: 2, prd: null }[environment.name]
  )
  assertWorkerDisruptionBudgets(
    resources,
    environment.name,
    {
      base: {
        'hatchet-worker-general': 1,
        'hatchet-worker-response-processor': 1,
        'hatchet-worker-response-processor-assessment': 1,
        'backend-assessment': 2,
      },
      stg: {
        'hatchet-worker-general': 0,
        'hatchet-worker-response-processor': 0,
        'hatchet-worker-response-processor-assessment': 0,
        'backend-assessment': 2,
      },
      prd: {
        'hatchet-worker-general': 1,
        'hatchet-worker-response-processor': 2,
        'hatchet-worker-response-processor-assessment': 2,
        'backend-assessment': 2,
      },
    }[environment.name]
  )
  assertWorkerRuntimeContracts(resources, environment.name)
  if (['stg', 'prd'].includes(environment.name)) {
    assertAssessmentChatContract(resources, environment.name)
  }
  assertArgoReplicaExceptions(resources, environment.name)
}

const hpaResources = parseManifest(
  renderChart(hpaEnvironment),
  hpaEnvironment.name
)
assertReplicaOwnership(hpaResources, hpaEnvironment.name, 17)
assertHpaSchema(hpaResources, hpaEnvironment.name)
assertArgoReplicaExceptions(hpaResources, hpaEnvironment.name)

const burstResources = parseManifest(
  renderChart(burstEnvironment),
  burstEnvironment.name
)
assertReplicaOwnership(burstResources, burstEnvironment.name, 18)
assertPwaBurstTier(burstResources, burstEnvironment.name)
assertArgoReplicaExceptions(burstResources, burstEnvironment.name)

for (const valuesSource of [
  `${chartPath}/values.yaml`,
  ...environments.flatMap(({ values }) => (values ? [values] : [])),
]) {
  const valuesDocument = parseAllDocuments(
    readFileSync(valuesSource, 'utf8')
  )[0]
  assert.equal(valuesDocument.errors.length, 0)
  assertNoAutoscalingStanzas(valuesDocument.toJSON(), valuesSource)
}

assertNegativeFixtures()

console.log(
  `Replica ownership, Argo replica exception, PWA burst tier, worker runtime contract, and disruption budget checks passed for ${environments.length} default Helm renders (stg and prd with the PWA burst tier), one all-three-HPA render, one PWA burst render, three values files, and eleven negative fixtures`
)
