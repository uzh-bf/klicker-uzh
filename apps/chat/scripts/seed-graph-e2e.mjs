import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { prisma, requireDisposableDatabase } from '@klicker-uzh/prisma'

// This fixture is deliberately separate from the application and general seed.
// It publishes only synthetic concepts to the seeded Benibot's disposable KB.
const host = process.env.GRAPH_RETRIEVAL_TEST_HOST ?? '127.0.0.1'
const port = Number(process.env.GRAPH_RETRIEVAL_TEST_PORT)
if (
  !['127.0.0.1', 'localhost', 'host.docker.internal'].includes(host) ||
  !Number.isInteger(port) ||
  port < 1 ||
  port > 65535
) {
  throw new Error('Supply an explicit disposable local FalkorDB host and port')
}
const require = createRequire(import.meta.url)
const graphRequire = createRequire(
  require.resolve('@klicker-uzh/knowledge-graph')
)
const { FalkorDB } = graphRequire('falkordb')
// GRAPH_CHATBOT_ID targets another seeded chatbot, such as the isolated
// chatbot of the `mcp` profile.
const chatbotId =
  process.env.GRAPH_CHATBOT_ID ?? '8f9c2e1d-4b7a-4c3e-9f5d-1a2b3c4d5e6f'
// GRAPH_FIXTURE=kg-relations-v1 publishes the synthetic typed-relation rows
// from the generator contract fixture instead of the three-concept graph.
// GRAPH_FIXTURE=guided-start publishes a synthetic course map large enough for
// the map's guided start (more than eight concepts, with cited pages).
const relationFixture = process.env.GRAPH_FIXTURE === 'kg-relations-v1'
const guidedFixture = process.env.GRAPH_FIXTURE === 'guided-start'
if (
  process.env.GRAPH_FIXTURE !== undefined &&
  !relationFixture &&
  !guidedFixture
)
  throw new Error('Unknown GRAPH_FIXTURE')
const buildId = relationFixture
  ? 'ce800000-0000-4000-8000-000000000002'
  : guidedFixture
    ? 'ce800000-0000-4000-8000-000000000003'
    : 'ce800000-0000-4000-8000-000000000001'

// The fixture cites placeholder resources res-1 and res-2. Evidence resolves
// only to sources recorded on the published build, so both are recorded as
// synthetic build sources.
const relationFixtureSources = [
  {
    placeholder: 'res-1',
    resourceId: 'ce800000-0000-4000-8000-0000000000a1',
    title: 'Synthetic counting slides',
  },
  {
    placeholder: 'res-2',
    resourceId: 'ce800000-0000-4000-8000-0000000000a2',
    title: 'Synthetic counting notes',
  },
]

async function publishRelationFixture(graph) {
  const fixture = JSON.parse(
    readFileSync(
      new URL(
        '../../../packages/knowledge-graph/test/fixtures/kgRelationsV1.json',
        import.meta.url
      ),
      'utf8'
    )
  )
  const resourceIds = Object.fromEntries(
    relationFixtureSources.map((source) => [
      source.placeholder,
      source.resourceId,
    ])
  )
  const withResources = (properties) =>
    typeof properties.internal_evidence_refs === 'string'
      ? {
          ...properties,
          internal_evidence_refs: properties.internal_evidence_refs.replace(
            /res-[12]/g,
            (placeholder) => resourceIds[placeholder]
          ),
        }
      : properties
  for (const node of fixture.nodes) {
    const label = node.labels[0]
    if (!/^[A-Za-z]+$/.test(label)) throw new Error('Unexpected fixture label')
    await graph.query(`CREATE (n:${label}) SET n = $properties`, {
      params: { properties: withResources(node.properties) },
    })
  }
  for (const edge of fixture.edges) {
    await graph.query(
      `MATCH (source {kg_node_id: $source}), (target {kg_node_id: $target})
       CREATE (source)-[r:RELATED]->(target) SET r = $properties`,
      {
        params: {
          source: edge.source,
          target: edge.target,
          properties: withResources(edge.properties),
        },
      }
    )
  }
}
// Synthetic concepts only. Each row: key, label, type, cited pages in the
// synthetic slides (res-1) and notes (res-2).
const guidedSources = [
  {
    placeholder: 'res-1',
    resourceId: 'ce800000-0000-4000-8000-0000000000b1',
    title: 'Synthetische Folien Finanzmärkte',
  },
  {
    placeholder: 'res-2',
    resourceId: 'ce800000-0000-4000-8000-0000000000b2',
    title: 'Synthetisches Skript Finanzmärkte',
  },
]
const guidedNodes = [
  ['rendite', 'Rendite', 'Concept', 'res-1|2,3,4,9;res-2|1,2,5'],
  ['risiko', 'Risiko', 'Concept', 'res-1|5,6,10;res-2|3,4'],
  ['diversifikation', 'Diversifikation', 'Method', 'res-1|11,12;res-2|8,9'],
  ['portfolio', 'Portfolio', 'Concept', 'res-1|7,8,13;res-2|6'],
  ['kapitalmarkt', 'Kapitalmarkt', 'Concept', 'res-1|1;res-2|1'],
  ['zins', 'Zins', 'Concept', 'res-1|3;res-2|2'],
  ['volatilitaet', 'Volatilität', 'Metric', 'res-1|6;res-2|4'],
  ['varianz', 'Varianz', 'Metric', 'res-1|14'],
  ['kovarianz', 'Kovarianz', 'Metric', 'res-1|15'],
  ['korrelation', 'Korrelation', 'Metric', 'res-1|16;res-2|10'],
  ['klumpenrisiko', 'Klumpenrisiko', 'Concept', 'res-2|9'],
  ['effizienzlinie', 'Effizienzlinie', 'Model', 'res-1|18'],
  ['capm', 'CAPM', 'Model', 'res-1|40,41,42,43;res-2|30,31'],
  ['beta', 'Beta-Faktor', 'Metric', 'res-1|42'],
  ['marktportfolio', 'Marktportfolio', 'Concept', 'res-1|39'],
  ['risikopraemie', 'Risikoprämie', 'Concept', 'res-1|44'],
  ['anleihe', 'Anleihe', 'Instrument', 'res-1|20;res-2|12'],
  ['aktie', 'Aktie', 'Instrument', 'res-1|21;res-2|13'],
  ['dividende', 'Dividende', 'Concept', 'res-2|14'],
  ['barwert', 'Barwert', 'Method', 'res-1|24'],
  ['diskontierung', 'Diskontierung', 'Method', 'res-1|25'],
  ['inflation', 'Inflation', 'Concept', 'res-2|16'],
]
const guidedEdges = [
  ['rendite', 'risiko', 'contrasts_with'],
  ['rendite', 'zins', 'related'],
  ['rendite', 'portfolio', 'part_of'],
  ['rendite', 'aktie', 'applies_to'],
  ['rendite', 'anleihe', 'applies_to'],
  ['rendite', 'dividende', 'related'],
  ['risiko', 'volatilitaet', 'has_variable'],
  ['risiko', 'diversifikation', 'related'],
  ['risiko', 'klumpenrisiko', 'is_a'],
  ['risiko', 'varianz', 'has_variable'],
  ['risiko', 'risikopraemie', 'related'],
  ['diversifikation', 'portfolio', 'applies_to'],
  ['diversifikation', 'korrelation', 'related'],
  ['diversifikation', 'klumpenrisiko', 'related'],
  ['portfolio', 'effizienzlinie', 'related'],
  ['portfolio', 'kovarianz', 'has_variable'],
  ['portfolio', 'varianz', 'has_variable'],
  ['kapitalmarkt', 'aktie', 'part_of'],
  ['kapitalmarkt', 'anleihe', 'part_of'],
  ['kapitalmarkt', 'zins', 'related'],
  ['zins', 'barwert', 'applies_to'],
  ['zins', 'inflation', 'related'],
  ['barwert', 'diskontierung', 'related'],
  ['varianz', 'kovarianz', 'related'],
  ['kovarianz', 'korrelation', 'related'],
  ['capm', 'beta', 'has_variable'],
  ['capm', 'marktportfolio', 'related'],
  ['capm', 'risikopraemie', 'has_formula'],
  ['capm', 'rendite', 'applies_to'],
  ['capm', 'risiko', 'applies_to'],
  ['capm', 'effizienzlinie', 'related'],
  ['capm', 'portfolio', 'applies_to'],
  ['marktportfolio', 'beta', 'related'],
]

async function publishGuidedFixture(graph) {
  const refs = (value) =>
    value.replace(
      /res-[12]/g,
      (placeholder) =>
        guidedSources.find((source) => source.placeholder === placeholder)
          .resourceId
    )
  for (const [key, name, type, evidence] of guidedNodes) {
    await graph.query(`CREATE (n:${type}) SET n = $properties`, {
      params: {
        properties: {
          kg_node_id: `node_${key}`,
          name,
          entity_type: type,
          description: `Synthetische Definition von ${name}.`,
          internal_evidence_refs: refs(evidence),
        },
      },
    })
  }
  for (const [source, target, relationType] of guidedEdges) {
    await graph.query(
      `MATCH (source {kg_node_id: $source}), (target {kg_node_id: $target})
       CREATE (source)-[r:RELATED]->(target) SET r = $properties`,
      {
        params: {
          source: `node_${source}`,
          target: `node_${target}`,
          properties: {
            relation_type: relationType,
            relation_status: 'source',
            kg_direction: 'source_to_target',
            internal_evidence_refs: refs('res-1|1'),
          },
        },
      }
    )
  }
}

let client
try {
  await requireDisposableDatabase(prisma)
  const bindings = await prisma.kBChatbot.findMany({
    where: { chatbotId, isEnabled: true },
    select: { kbId: true },
  })
  if (bindings.length !== 1)
    throw new Error('Seeded chatbot must have exactly one KB')
  const kbId = bindings[0].kbId
  const resources = await prisma.kBResource.findMany({
    // Match the app's staleness digest, which covers course content only.
    where: {
      kbId,
      deletedAt: null,
      activeContentSha256: { not: null },
      materialType: 'COURSE_CONTENT',
    },
    select: { id: true, activeContentSha256: true },
    orderBy: { id: 'asc' },
  })
  const digest = createHash('sha256')
  for (const resource of resources) {
    digest.update(`${resource.id}:${resource.activeContentSha256}\n`)
  }
  const graphName = `klickeruzh:kb:${kbId}:${buildId}`
  if (process.env.DRY_RUN !== 'false') {
    console.log(
      relationFixture
        ? 'Dry run: publish synthetic typed-relation graph to seeded chatbot KB'
        : guidedFixture
          ? 'Dry run: publish synthetic guided-start graph to seeded chatbot KB'
          : 'Dry run: publish synthetic three-concept graph to seeded chatbot KB'
    )
  } else {
    client = await FalkorDB.connect({
      socket: { host, port, connectTimeout: 2000 },
    })
    const graph = client.selectGraph(graphName)
    if (relationFixture) {
      await graph.delete().catch(() => undefined)
      await publishRelationFixture(graph)
    } else if (guidedFixture) {
      await graph.delete().catch(() => undefined)
      await publishGuidedFixture(graph)
    } else {
      await graph.query(`
      MERGE (a:Concept {name: 'Diversification'})
      SET a.description = 'Synthetic definition: spreading an investment across several assets.'
      MERGE (b:Concept {name: 'Covariance'})
      SET b.description = 'Synthetic definition: how two asset returns move together.<SEP>A second merged synthetic description.'
      MERGE (c:Concept {name: 'Portfolio risk'})
      MERGE (a)-[:RELATED]->(b)
      MERGE (b)-[:RELATED]->(c)
    `)
    }
    const data = {
      kbId,
      graphName,
      sourceContentDigest: digest.digest('hex'),
      status: 'SUCCEEDED',
    }
    await prisma.kBGraphBuild.upsert({
      where: { id: buildId },
      create: { id: buildId, ...data },
      update: data,
    })
    for (const source of relationFixture
      ? relationFixtureSources
      : guidedFixture
        ? guidedSources
        : []) {
      await prisma.kBGraphBuildSource.upsert({
        where: {
          buildId_resourceId: { buildId, resourceId: source.resourceId },
        },
        create: {
          buildId,
          resourceId: source.resourceId,
          title: source.title,
          type: 'BLOB',
          contentSha256: createHash('sha256')
            .update(source.resourceId)
            .digest('hex'),
        },
        update: {},
      })
    }
    await prisma.kB.update({
      where: { id: kbId },
      data: { knowledgeGraphEnabled: true, publishedGraphBuildId: buildId },
    })
    console.log('Synthetic graph published for native browser E2E')
  }
} finally {
  await client?.close()
  await prisma.$disconnect()
}
