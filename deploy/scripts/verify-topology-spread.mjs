// Verifies the chart's topology-spread contract by rendering the deployment
// chart with helm and inspecting the rendered Deployment pod specs. Production
// values define the constraints, but a workload receives them only when its
// template forwards the value to the pod spec, so reading the values file
// cannot show whether a scheduling policy reaches Kubernetes.
//
// Run from the repository root after changing scheduling values:
//   node deploy/scripts/verify-topology-spread.mjs
//
// The required `check` workflow runs this script together with the negative
// cases in `deploy/scripts/verify-topology-spread.test.mjs`.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseAllDocuments } from 'yaml'

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const chartPath = join(repoRoot, 'deploy', 'charts', 'klicker-uzh-v3')
const stagingValuesPath = join(repoRoot, 'deploy', 'env-uzh-stg', 'values.yaml')
const productionValuesPath = join(
  repoRoot,
  'deploy',
  'env-uzh-prd',
  'values.yaml'
)

const releaseName = 'app-klicker'
const componentLabel = 'app.kubernetes.io/component'
const tierLabel = 'klicker.uzh.ch/tier'
const spreadField = 'topologySpreadConstraints'
const expectedMaxSkew = 1
const hostnameKey = 'kubernetes.io/hostname'
const topologyKeys = ['topology.kubernetes.io/zone', hostnameKey]
const expectedMinDomains = 2
const expectedMatchLabelKeys = ['pod-template-hash']
const deploymentSpreadPath = '$.spec.template.spec.topologySpreadConstraints'

// The complete production contract. `origin` separates the workloads this
// chart revision started rendering from the MCP workloads whose templates
// already forwarded the value: the MCP pair keeps the constraints it already
// rendered, so weakening them to satisfy this check is a regression.
// `hardHostname` marks the workloads on the reserved assessment nodes. Their
// hostname constraint must be DoNotSchedule: with a preference, all Pods move
// to the surviving node during an outage and stay there afterwards.
export const expectedSpread = [
  {
    component: 'hatchet-worker-general',
    valuesPath: 'hatchet.workers.general',
    origin: 'this-change',
  },
  {
    component: 'hatchet-worker-response-processor',
    valuesPath: 'hatchet.workers.responseProcessor',
    origin: 'this-change',
  },
  {
    component: 'hatchet-worker-response-processor-assessment',
    valuesPath: 'hatchet.workers.responseProcessorAssessment',
    origin: 'this-change',
    hardHostname: true,
  },
  {
    component: 'frontend-assessment',
    valuesPath: 'assessment.frontendPWA',
    origin: 'this-change',
    hardHostname: true,
  },
  {
    component: 'backend-assessment',
    valuesPath: 'assessment.backendGraphql',
    origin: 'this-change',
    hardHostname: true,
  },
  {
    component: 'frontend-assessment-assets',
    valuesPath: 'assessment.frontendPWA.releaseAssets',
    origin: 'this-change',
    hardHostname: true,
  },
  {
    component: 'response-api-assessment',
    valuesPath: 'assessment.responseApi',
    origin: 'this-change',
    hardHostname: true,
  },
  {
    component: 'chat-assessment',
    valuesPath: 'chatAssessment',
    origin: 'this-change',
    hardHostname: true,
  },
  {
    component: 'mcp-student',
    valuesPath: 'mcpStudent',
    origin: 'pre-existing',
  },
  {
    component: 'mcp-lecturer',
    valuesPath: 'mcpLecturer',
    origin: 'pre-existing',
  },
  {
    component: 'frontend-pwa',
    tier: 'burst',
    valuesPath: 'frontendPWA.burst',
    origin: 'this-change',
  },
]

// The staging contract: only the PWA burst tier spreads there. Its selector
// also names the tier, so the baseline PWA pods do not count toward the skew.
export const expectedStagingSpread = [
  {
    component: 'frontend-pwa',
    tier: 'burst',
    valuesPath: 'frontendPWA.burst',
    origin: 'this-change',
  },
]

export const renderConfigurations = [
  { label: 'chart defaults', valuesPath: undefined },
  { label: 'staging values', valuesPath: stagingValuesPath },
  { label: 'production values', valuesPath: productionValuesPath },
]

// Property paths of every spread field in a parsed document. The walk is
// structural: a serialized substring search would also match the field name
// inside string data, such as a container argument or a quoted manifest.
export function findSpreadFields(value, path = '$') {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) =>
      findSpreadFields(item, `${path}[${index}]`)
    )
  }
  if (value === null || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([key, nested]) =>
    key === spreadField
      ? [`${path}.${key}`]
      : findSpreadFields(nested, `${path}.${key}`)
  )
}

export function findRenderedSpreadFields(documents) {
  return documents.flatMap((document) =>
    findSpreadFields(document).map((path) => ({
      kind: document?.kind ?? 'document without kind',
      name: document?.metadata?.name ?? 'document without name',
      path,
    }))
  )
}

// A workload is its component, plus its pod tier where it has one: the
// baseline and burst PWA Deployments share the frontend-pwa component.
function workloadIdentity(component, tier) {
  return tier === undefined ? component : `${component} (${tier} tier)`
}

export function inspectRenderedDeployments(documents) {
  return documents
    .filter((document) => document?.kind === 'Deployment')
    .map((deployment) => {
      const labels = deployment.spec?.template?.metadata?.labels
      return {
        name: deployment.metadata?.name ?? 'Deployment without name',
        component: labels?.[componentLabel],
        tier: labels?.[tierLabel],
        constraints: deployment.spec?.template?.spec?.[spreadField],
      }
    })
}

// The production render must carry the field only where the workload contract
// below inspects it in detail. A values-driven workload of another kind (the
// PreSync migrate Job renders `migrator` values into its pod spec) would
// otherwise carry a scheduling policy that no assertion looks at.
export function findUnlistedSpreadFields(documents, label = 'production') {
  return findRenderedSpreadFields(documents)
    .filter(
      (field) =>
        field.kind !== 'Deployment' || field.path !== deploymentSpreadPath
    )
    .map(
      (field) =>
        `${label} values: ${field.kind} ${field.name} renders ${field.path}; ` +
        `the ${label} contract covers only Deployment pod specs`
    )
}

function evaluateConstraint(
  { component, tier, hardHostname = false },
  topologyKey,
  constraint
) {
  const failures = []
  const hard = hardHostname && topologyKey === hostnameKey
  const expectedWhenUnsatisfiable = hard ? 'DoNotSchedule' : 'ScheduleAnyway'
  const workload = workloadIdentity(component, tier)
  if (constraint?.maxSkew !== expectedMaxSkew) {
    failures.push(
      `${component}: the ${topologyKey} constraint has maxSkew ${JSON.stringify(
        constraint?.maxSkew
      )}, expected ${expectedMaxSkew}`
    )
  }
  if (constraint?.whenUnsatisfiable !== expectedWhenUnsatisfiable) {
    failures.push(
      `${component}: the ${topologyKey} constraint has ` +
        `whenUnsatisfiable ${JSON.stringify(
          constraint?.whenUnsatisfiable
        )}, expected ${expectedWhenUnsatisfiable}`
    )
  }
  if (hard && constraint?.minDomains !== expectedMinDomains) {
    failures.push(
      `${component}: the ${topologyKey} constraint has minDomains ` +
        `${JSON.stringify(constraint?.minDomains)}, expected ` +
        `${expectedMinDomains} (one remaining node would take every Pod)`
    )
  }
  if (
    hard &&
    JSON.stringify(constraint?.matchLabelKeys) !==
      JSON.stringify(expectedMatchLabelKeys)
  ) {
    failures.push(
      `${component}: the ${topologyKey} constraint has matchLabelKeys ` +
        `${JSON.stringify(constraint?.matchLabelKeys)}, expected ` +
        `${JSON.stringify(expectedMatchLabelKeys)} (each revision must ` +
        'spread on its own)'
    )
  }
  if (hard && ![undefined, 'Ignore'].includes(constraint?.nodeTaintsPolicy)) {
    failures.push(
      `${component}: the ${topologyKey} constraint has nodeTaintsPolicy ` +
        `${JSON.stringify(constraint.nodeTaintsPolicy)}; an unavailable node ` +
        'must keep counting as a domain'
    )
  }
  const selected = constraint?.labelSelector?.matchLabels?.[componentLabel]
  if (selected !== component) {
    failures.push(
      `${component}: the ${topologyKey} constraint selects ${JSON.stringify(
        selected
      )}, expected ${component}`
    )
  }
  const selectedTier = constraint?.labelSelector?.matchLabels?.[tierLabel]
  // An untiered workload's pods carry no tier label, so a selector naming a
  // tier would match none of them.
  if (selectedTier !== tier) {
    failures.push(
      `${workload}: the ${topologyKey} constraint selects tier ${JSON.stringify(
        selectedTier
      )}, expected ${JSON.stringify(tier)}`
    )
  }
  return failures
}

export function evaluateSpreadContract(
  deployments,
  expected = expectedSpread,
  label = 'production'
) {
  const failures = []
  const renderedComponents = new Set()
  const renderedSpread = new Map()

  for (const deployment of deployments) {
    if (deployment.component === undefined) {
      if (Array.isArray(deployment.constraints)) {
        failures.push(
          `${deployment.name}: renders ${spreadField} without an ` +
            `${componentLabel} pod label`
        )
      }
      continue
    }
    const workload = workloadIdentity(deployment.component, deployment.tier)
    renderedComponents.add(workload)
    if (Array.isArray(deployment.constraints)) {
      renderedSpread.set(workload, deployment.constraints)
    }
  }

  const expectedComponents = new Set()
  for (const entry of expected) {
    const workload = workloadIdentity(entry.component, entry.tier)
    expectedComponents.add(workload)
    if (!renderedComponents.has(workload)) {
      failures.push(
        `${workload}: no Deployment carries these pod labels ` +
          `in the ${label} render`
      )
      continue
    }
    const constraints = renderedSpread.get(workload)
    if (constraints === undefined) {
      failures.push(
        `${workload}: the ${label} render forwards no ${spreadField} ` +
          `to the pod spec, so ${entry.valuesPath} stays inert`
      )
      continue
    }
    if (constraints.length !== topologyKeys.length) {
      failures.push(
        `${workload}: expected exactly ${topologyKeys.length} constraints ` +
          `(${topologyKeys.join(', ')}), found ${constraints.length}`
      )
    }
    for (const topologyKey of topologyKeys) {
      const matching = constraints.filter(
        (constraint) => constraint?.topologyKey === topologyKey
      )
      if (matching.length !== 1) {
        failures.push(
          `${workload}: expected exactly one ${topologyKey} constraint, ` +
            `found ${matching.length}`
        )
        continue
      }
      failures.push(...evaluateConstraint(entry, topologyKey, matching[0]))
    }
  }

  for (const [component, constraints] of renderedSpread) {
    if (expectedComponents.has(component)) continue
    failures.push(
      `${component}: renders ${spreadField} (${constraints.length} constraints) ` +
        'although the expected contract does not cover this workload; ' +
        'extend expectedSpread or remove the values entry'
    )
  }

  return failures
}

// Values paths that own a spread field, such as `hatchet.workers.general` for
// `hatchet.workers.general.topologySpreadConstraints`. The production values
// are the second source of truth for the contract's membership: without them,
// deleting an entry from `expectedSpread` would silently drop its assertions.
export function findValuesSpreadOwners(value, path = []) {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) =>
      findValuesSpreadOwners(item, [...path, index])
    )
  }
  if (value === null || typeof value !== 'object') return []
  return Object.entries(value).flatMap(([key, nested]) =>
    key === spreadField
      ? [path.join('.')]
      : findValuesSpreadOwners(nested, [...path, key])
  )
}

export function evaluateValuesContract(
  values,
  expected = expectedSpread,
  label = 'production'
) {
  const failures = []
  const defined = new Set(findValuesSpreadOwners(values))
  const covered = new Set(expected.map((entry) => entry.valuesPath))

  for (const valuesPath of defined) {
    if (covered.has(valuesPath)) continue
    failures.push(
      `${label} values: ${valuesPath}.${spreadField} defines a scheduling ` +
        'policy that the expected contract does not cover; extend ' +
        'expectedSpread or remove the values entry'
    )
  }
  for (const valuesPath of covered) {
    if (defined.has(valuesPath)) continue
    failures.push(
      `the ${label} contract covers ${valuesPath}, but the ${label} values define ` +
        `no ${spreadField} there; the contract entry is stale`
    )
  }

  return failures
}

export function readValues(valuesPath = productionValuesPath) {
  const documents = parseAllDocuments(readFileSync(valuesPath, 'utf8'))
  const parseErrors = documents.flatMap((document) => document.errors)
  if (parseErrors.length > 0) {
    throw new Error(`${valuesPath} is not valid YAML: ${parseErrors[0]}`)
  }
  return documents.map((document) => document.toJS()).filter(Boolean)
}

function parseRenderedDocuments(rendered) {
  const documents = parseAllDocuments(rendered)
  const parseErrors = documents.flatMap((document) => document.errors)
  if (parseErrors.length > 0) {
    throw new Error(`render produced invalid YAML: ${parseErrors[0]}`)
  }
  return documents.map((document) => document.toJS()).filter(Boolean)
}

function helm(args) {
  try {
    return execFileSync('helm', args, {
      cwd: repoRoot,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(
        'helm is not installed; the chart scheduling check needs the Helm CLI'
      )
    }
    const detail = String(error.stderr ?? '').trim()
    throw new Error(
      `helm ${args.join(' ')} failed${detail ? `:\n${detail}` : ''}`
    )
  }
}

export function lintChart(valuesPath) {
  const args = ['lint', chartPath]
  if (valuesPath !== undefined) args.push('--values', valuesPath)
  helm(args)
}

export function renderChart(valuesPath) {
  const args = ['template', releaseName, chartPath]
  if (valuesPath !== undefined) args.push('--values', valuesPath)
  return parseRenderedDocuments(helm(args))
}

// Lint and render every supported configuration, then assert that only the
// workloads in the production and staging contracts carry spread constraints
// and that each of them carries the intended scheduling settings.
export function verifyChartContract() {
  for (const render of renderConfigurations) lintChart(render.valuesPath)

  const failures = []
  failures.push(
    ...readValues().flatMap((values) => evaluateValuesContract(values))
  )
  failures.push(
    ...readValues(stagingValuesPath).flatMap((values) =>
      evaluateValuesContract(values, expectedStagingSpread, 'staging')
    )
  )
  let productionDocuments = []
  for (const render of renderConfigurations) {
    const documents = renderChart(render.valuesPath)
    if (render.label === 'production values') {
      productionDocuments = documents
      continue
    }
    if (render.label === 'staging values') {
      failures.push(...findUnlistedSpreadFields(documents, 'staging'))
      failures.push(
        ...evaluateSpreadContract(
          inspectRenderedDeployments(documents),
          expectedStagingSpread,
          'staging'
        )
      )
      continue
    }
    for (const field of findRenderedSpreadFields(documents)) {
      failures.push(
        `${render.label}: ${field.kind} ${field.name} renders ${field.path}; ` +
          'the chart must render the field only where the values define it'
      )
    }
  }

  failures.push(...findUnlistedSpreadFields(productionDocuments))
  failures.push(
    ...evaluateSpreadContract(inspectRenderedDeployments(productionDocuments))
  )
  return failures
}

export function summarizeContract() {
  const rendered = expectedSpread.filter(
    (entry) => entry.origin === 'this-change'
  )
  const existing = expectedSpread.filter(
    (entry) => entry.origin === 'pre-existing'
  )
  return (
    `${rendered.length} workloads newly render zone and hostname constraints ` +
    `(${rendered.map((entry) => entry.component).join(', ')}); ` +
    `${existing.length} keep the constraints they already rendered ` +
    `(${existing.map((entry) => entry.component).join(', ')}); ` +
    `staging values spread only ${expectedStagingSpread
      .map((entry) => `${entry.component} ${entry.tier}`)
      .join(', ')}; chart defaults render no spread field`
  )
}

function main() {
  let failures
  try {
    failures = verifyChartContract()
  } catch (error) {
    console.error(error.message)
    return 2
  }
  if (failures.length > 0) {
    console.error('topology spread verification failed:')
    for (const failure of failures) console.error(`- ${failure}`)
    return 1
  }
  console.log(
    `topology spread verification passed: ${summarizeContract()} (${helm([
      'version',
      '--short',
    ]).trim()})`
  )
  return 0
}

const isMain =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href
if (isMain) process.exit(main())
