import type { KnowledgeGraphNode } from '@klicker-uzh/types'
import { KnowledgeGraphInputError } from './queries.js'

export const GRAPH_SEARCH_SEED_LIMIT = 4
export const GRAPH_SEARCH_HINT_LIMIT = 6
export const GRAPH_SEARCH_QUERY_TIMEOUT_MS = 500
export const GRAPH_SEARCH_NODE_SCAN_LIMIT = 10_000
export const GRAPH_SEARCH_ADJACENCY_LIMIT = 1000

const STOP_WORDS = new Set(
  'a an and are as at be by can do does for from how i in is it of on or that the this to what when where which why with und oder der die das den dem des ein eine einer einem einen ist sind wie was warum welche welcher welches mit von zu im in auf für'.split(
    ' '
  )
)

function queryTokens(query: string): string[] {
  if (typeof query !== 'string' || query.length > 2000 || !query.trim()) {
    throw new KnowledgeGraphInputError('Invalid graph search query')
  }
  const tokens = query.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}-]*/gu) ?? []
  return tokens.length <= 100 ? tokens : []
}

const MIN_FOLDED_STEM = 4

/** Endings a regular German or English noun adds to its base form. */
const WORD_FORM_ENDINGS = new Set([
  'e',
  'n',
  's',
  'en',
  'es',
  'se',
  'sen',
  'ses',
  'nen',
])

/** Removes a plural umlaut and rewrites an English "-ies" plural to "-y". */
function normalizeWordForm(word: string): string {
  // Nouns ending in -ung form their plural without an umlaut, and pairs such
  // as "Forderung" and "Förderung" are different words.
  const plain = /ung(en)?$/.test(word)
    ? word
    : word.replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u')
  return plain.length > MIN_FOLDED_STEM && plain.endsWith('ies')
    ? `${plain.slice(0, -3)}y`
    : plain
}

/**
 * Reduces a word to a key that its German and English singular, plural and
 * case forms share, so "Banken" and "Bank" get one key, as do "Zahlungsströme"
 * and "Zahlungsstrom". Unrelated words can share a key ("Status" and
 * "Statue"), so a key only groups candidates for `isPhraseFormOf`.
 */
function foldWordForm(word: string): string {
  if (STOP_WORDS.has(word)) return word
  let stem = normalizeWordForm(word)
  while (stem.length > MIN_FOLDED_STEM && /[ens]$/.test(stem)) {
    stem = stem.slice(0, -1)
  }
  return stem
}

/** Folds every word of a normalized, space-separated phrase. */
function foldPhrase(phrase: string): string {
  return phrase.split(' ').map(foldWordForm).join(' ')
}

/**
 * Whether two normalized phrases differ only by regular noun endings: word by
 * word, one form equals the other or adds a single ending to it.
 */
function isPhraseFormOf(phrase: string, other: string): boolean {
  const words = phrase.split(' ').map(normalizeWordForm)
  const otherWords = other.split(' ').map(normalizeWordForm)
  return (
    words.length === otherWords.length &&
    words.every((word, index) => {
      const otherWord = otherWords[index]!
      const [base, form] =
        word.length <= otherWord.length ? [word, otherWord] : [otherWord, word]
      return (
        form.startsWith(base) &&
        (form.length === base.length ||
          WORD_FORM_ENDINGS.has(form.slice(base.length)))
      )
    })
  )
}

export function graphSearchTerms(query: string): string[] {
  return [...new Set(queryTokens(query))].filter(
    (term) => term.length >= 2 && !STOP_WORDS.has(term)
  )
}

/**
 * Display-label anchors: a complete label phrase, or its singular or plural
 * form when exactly one concept has that form. No substring matches or
 * inferred aliases.
 */
export function selectGraphSearchSeeds(
  nodes: KnowledgeGraphNode[],
  query: string
): KnowledgeGraphNode[] {
  const tokens = queryTokens(query)
  const phrases = new Map<string, { position: number; length: number }>()
  for (let position = 0; position < tokens.length; position++) {
    for (
      let length = 1;
      length <= Math.min(6, tokens.length - position);
      length++
    ) {
      const phrase = tokens.slice(position, position + length).join(' ')
      if (phrase.length < 2 || phrase.length > 100 || STOP_WORDS.has(phrase))
        continue
      if (!phrases.has(phrase)) phrases.set(phrase, { position, length })
    }
  }
  const foldedPhrases = new Map<
    string,
    { phrase: string; position: number; length: number }[]
  >()
  for (const [phrase, match] of phrases) {
    const folded = foldPhrase(phrase)
    const sharing = foldedPhrases.get(folded) ?? []
    sharing.push({ phrase, ...match })
    foldedPhrases.set(folded, sharing)
  }
  const labelled = nodes.flatMap((node) => {
    if (
      node.displayLabel.length > 100 ||
      /^Concept \d+$/.test(node.displayLabel)
    )
      return []
    const label = queryTokens(node.displayLabel).join(' ')
    return [{ node, label, folded: foldPhrase(label) }]
  })
  const foldedLabelCounts = new Map<string, number>()
  for (const { folded } of labelled) {
    foldedLabelCounts.set(folded, (foldedLabelCounts.get(folded) ?? 0) + 1)
  }
  const matches = labelled
    .flatMap(({ node, label, folded }) => {
      const exact = phrases.get(label)
      if (exact) return [{ node, label, exact: true, ...exact }]
      // A folded form anchors only when it identifies a single concept.
      const match =
        foldedLabelCounts.get(folded) === 1
          ? foldedPhrases
              .get(folded)
              ?.find(({ phrase }) => isPhraseFormOf(phrase, label))
          : undefined
      return match
        ? [
            {
              node,
              label,
              exact: false,
              position: match.position,
              length: match.length,
            },
          ]
        : []
    })
    .sort(
      (a, b) =>
        b.length - a.length ||
        Number(b.exact) - Number(a.exact) ||
        b.label.length - a.label.length ||
        a.position - b.position ||
        (BigInt(a.node.id) < BigInt(b.node.id) ? -1 : 1)
    )
  const selected: typeof matches = []
  for (const match of matches) {
    if (
      selected.some(
        (other) =>
          match.position < other.position + other.length &&
          other.position < match.position + match.length
      )
    )
      continue
    selected.push(match)
    if (selected.length === GRAPH_SEARCH_SEED_LIMIT) break
  }
  return selected.map(({ node }) => node)
}

export function graphSearchSeedsQuery() {
  return {
    cypher: `
      MATCH (n)
      WITH n LIMIT ${GRAPH_SEARCH_NODE_SCAN_LIMIT + 1}
      RETURN id(n) AS id, [] AS labels,
        {name: CASE WHEN size(toString(n.name)) <= 100 THEN n.name ELSE null END,
         title: CASE WHEN size(toString(n.title)) <= 100 THEN n.title ELSE null END,
         entity: CASE WHEN size(toString(n.entity)) <= 100 THEN n.entity ELSE null END}
          AS properties, 0 AS degree
    `,
    params: {},
  }
}

export function graphSearchNeighborsQuery(seedIds: string[], terms: string[]) {
  if (
    seedIds.length > GRAPH_SEARCH_SEED_LIMIT ||
    seedIds.some((id) => !/^\d+$/.test(id))
  ) {
    throw new KnowledgeGraphInputError('Invalid graph search seeds')
  }
  return {
    cypher: `
      MATCH (seed)-[relation]-(neighbor)
      WHERE id(seed) IN [seedId IN $seedIds | toInteger(seedId)]
      WITH seed, relation, neighbor LIMIT ${GRAPH_SEARCH_ADJACENCY_LIMIT + 1}
      WITH collect({seed: seed, relation: relation, neighbor: neighbor}) AS rows
      WHERE size(rows) <= ${GRAPH_SEARCH_ADJACENCY_LIMIT}
      UNWIND rows AS row
      WITH row.seed AS seed, row.relation AS relation, row.neighbor AS neighbor
      WHERE NOT id(neighbor) IN [seedId IN $seedIds | toInteger(seedId)]
      WITH neighbor, count(DISTINCT seed) AS support,
        max(size([term IN $terms WHERE
          any(value IN [substring(toString(relation.keywords), 0, 2000), substring(toString(relation.description), 0, 2000), substring(toString(neighbor.name), 0, 100)]
            WHERE value IS NOT NULL AND toLower(toString(value)) CONTAINS term)])) AS relevance
      RETURN id(neighbor) AS id, [] AS labels,
        {name: CASE WHEN size(toString(neighbor.name)) <= 100 THEN neighbor.name ELSE null END,
         title: CASE WHEN size(toString(neighbor.title)) <= 100 THEN neighbor.title ELSE null END,
         entity: CASE WHEN size(toString(neighbor.entity)) <= 100 THEN neighbor.entity ELSE null END}
          AS properties, 0 AS degree
      ORDER BY relevance DESC, support DESC, id(neighbor) ASC
      LIMIT ${GRAPH_SEARCH_HINT_LIMIT}
    `,
    params: { seedIds, terms },
  }
}

export const GRAPH_MENTION_LIMIT = 12
const GRAPH_MENTION_TEXT_LIMIT = 8000
const GRAPH_MENTION_PHRASE_TOKENS = 6

/** "Head (Alias)" -> "Head"; undefined without one trailing parenthetical. */
function labelHead(label: string): string | undefined {
  if (!label.endsWith(')')) return undefined
  const open = label.lastIndexOf('(')
  if (open <= 0 || label.slice(open + 1, -1).includes(')')) return undefined
  const head = label.slice(0, open).trimEnd()
  return head.length > 0 ? head : undefined
}

/**
 * How a phrase matched its concept: its full label, the head of a label with a
 * parenthetical alias, or a singular or plural form of either.
 */
export type KnowledgeGraphMentionMatch = 'label' | 'alias' | 'form'

export type KnowledgeGraphMention = {
  node: KnowledgeGraphNode
  /** The phrase as it appears in the text, for locating it in rendered output. */
  text: string
  match: KnowledgeGraphMentionMatch
}

function mentionKey(value: string): string {
  return (value.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}-]*/gu) ?? []).join(
    ' '
  )
}

/**
 * Maps each concept label, and the head of a label ending in a parenthetical
 * alias ("Net present value (NPV)" -> "net present value"), to exactly one
 * concept. A key shared by several concepts resolves to the concept whose full
 * label equals it, and is dropped when that is still ambiguous, so a link never
 * points at a guessed concept. `folded` maps the folded form of those keys to
 * the concept and its keys, and holds a form only when all keys sharing it name
 * one concept.
 */
function mentionIndex(nodes: KnowledgeGraphNode[]): {
  exact: Map<string, KnowledgeGraphNode>
  folded: Map<string, { node: KnowledgeGraphNode; keys: string[] }>
} {
  const candidates = new Map<
    string,
    { full: KnowledgeGraphNode[]; head: KnowledgeGraphNode[] }
  >()
  const add = (key: string, node: KnowledgeGraphNode, full: boolean) => {
    if (key.length < 3 || STOP_WORDS.has(key)) return
    const entry = candidates.get(key) ?? { full: [], head: [] }
    entry[full ? 'full' : 'head'].push(node)
    candidates.set(key, entry)
  }
  for (const node of nodes) {
    const label = node.displayLabel.trim()
    if (label.length > 100 || /^Concept \d+$/.test(label)) continue
    add(mentionKey(label), node, true)
    const head = labelHead(label)
    if (head) add(mentionKey(head), node, false)
  }
  const index = new Map<string, KnowledgeGraphNode>()
  for (const [key, { full, head }] of candidates) {
    // Full-label matches take precedence over label heads, and the key links
    // only when exactly one concept remains.
    const matches = full.length > 0 ? full : head
    const [only] = matches
    if (matches.length === 1 && only) index.set(key, only)
  }
  const foldedCandidates = new Map<
    string,
    { concepts: Set<KnowledgeGraphNode>; keys: string[] }
  >()
  for (const [key, { full, head }] of candidates) {
    const foldedKey = foldPhrase(key)
    const entry = foldedCandidates.get(foldedKey) ?? {
      concepts: new Set(),
      keys: [],
    }
    for (const node of [...full, ...head]) entry.concepts.add(node)
    entry.keys.push(key)
    foldedCandidates.set(foldedKey, entry)
  }
  const folded = new Map<string, { node: KnowledgeGraphNode; keys: string[] }>()
  for (const [foldedKey, { concepts, keys }] of foldedCandidates) {
    const [only] = concepts
    if (concepts.size === 1 && only) folded.set(foldedKey, { node: only, keys })
  }
  return { exact: index, folded }
}

/**
 * Finds concept labels named in a text, verbatim or in their singular or plural
 * form. Longer phrases win over the words inside them, a verbatim label wins
 * over a folded form of the same length, each concept is reported once at its
 * first occurrence, and matches are returned in text order.
 */
export function selectGraphMentions(
  nodes: KnowledgeGraphNode[],
  text: string,
  limit = GRAPH_MENTION_LIMIT
): KnowledgeGraphMention[] {
  const bounded = text.slice(0, GRAPH_MENTION_TEXT_LIMIT)
  const index = mentionIndex(nodes)
  if (index.exact.size === 0) return []
  const tokens = [...bounded.matchAll(/[\p{L}\p{N}][\p{L}\p{N}-]*/gu)].map(
    (match) => ({
      value: match[0].toLowerCase(),
      start: match.index,
      end: match.index + match[0].length,
    })
  )
  const mentions: KnowledgeGraphMention[] = []
  const seen = new Set<string>()
  let position = 0
  while (position < tokens.length && mentions.length < limit) {
    let matched = 0
    for (
      let length = Math.min(
        GRAPH_MENTION_PHRASE_TOKENS,
        tokens.length - position
      );
      length > 0;
      length--
    ) {
      const phrase = tokens
        .slice(position, position + length)
        .map((token) => token.value)
        .join(' ')
      let node = index.exact.get(phrase)
      let match: KnowledgeGraphMentionMatch = 'form'
      if (node) {
        match =
          mentionKey(node.displayLabel.trim()) === phrase ? 'label' : 'alias'
      } else if (phrase.length >= 3 && !STOP_WORDS.has(phrase)) {
        const candidate = index.folded.get(foldPhrase(phrase))
        if (candidate?.keys.some((key) => isPhraseFormOf(phrase, key))) {
          node = candidate.node
        }
      }
      if (!node) continue
      matched = length
      if (!seen.has(node.id)) {
        seen.add(node.id)
        mentions.push({
          node,
          text: bounded.slice(
            tokens[position]!.start,
            tokens[position + length - 1]!.end
          ),
          match,
        })
      }
      break
    }
    position += Math.max(matched, 1)
  }
  return mentions
}
