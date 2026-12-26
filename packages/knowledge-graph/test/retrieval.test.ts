import { describe, expect, it } from 'vitest'
import {
  graphSearchNeighborsQuery,
  graphSearchSeedsQuery,
  graphSearchTerms,
  selectGraphMentions,
  selectGraphSearchSeeds,
} from '../src/retrieval.js'

describe('native graph retrieval queries', () => {
  it('anchors complete phrases and late acronyms without filling unrelated slots', () => {
    const nodes = ['pool', 'cost of capital', 'capital', 'NPV', 'pol'].map(
      (displayLabel, index) => ({
        id: String(index),
        displayLabel,
      })
    ) as Parameters<typeof selectGraphSearchSeeds>[0]
    const selected = selectGraphSearchSeeds(
      nodes,
      'Explain cost of capital; compare it with the final project measure NPV. Pooling differs.'
    )
    expect(selected.map((node) => node.id)).toEqual(['1', '3'])
    expect(selectGraphSearchSeeds(nodes, 'pooling policy')).toEqual([])
  })

  it('anchors a concept named in its singular or plural form, preferring the written label', () => {
    const nodes = [
      'Bank',
      'Zahlungsstrom',
      'Bond',
      'Forderung',
      'Aktie',
      'Aktien',
      'Status',
      'Preis',
    ].map((displayLabel, index) => ({
      id: String(index),
      displayLabel,
    })) as Parameters<typeof selectGraphSearchSeeds>[0]
    const ids = (query: string) =>
      selectGraphSearchSeeds(nodes, query).map((node) => node.id)
    expect(ids('Wie bewerten Banken die Zahlungsströme von bonds?')).toEqual([
      '1',
      '0',
      '2',
    ])
    // Two concepts share the folded form, so only the written label anchors.
    expect(ids('Aktien')).toEqual(['5'])
    expect(ids('Aktie')).toEqual(['4'])
    // A different word that differs only by an umlaut is not a plural.
    expect(ids('Was ist eine Förderung?')).toEqual([])
    // A different word that shares the folded key is not a form of the label.
    expect(ids('Eine Statue hat Preise und statuses.')).toEqual(['6', '7'])
    expect(ids('Statue')).toEqual([])
  })

  it('extracts bounded multilingual terms without adding query text to Cypher', () => {
    const terms = graphSearchTerms(
      'How does Korrelation affect diversification?'
    )
    expect(terms).toEqual(['korrelation', 'affect', 'diversification'])
    const query = graphSearchSeedsQuery()
    expect(query.params).toEqual({})
    expect(query.cypher).not.toContain('korrelation')
  })
  it('bounds term count and rejects oversized input', () => {
    expect(
      graphSearchTerms('one two three four five six seven eight nine ten')
    ).toHaveLength(10)
    expect(() => graphSearchTerms('x'.repeat(2001))).toThrow()
    expect(graphSearchTerms('word '.repeat(101))).toEqual([])
    expect(graphSearchTerms('how does it')).toEqual([])
  })
  it('rejects injected graph IDs before database access', () => {
    expect(() => graphSearchNeighborsQuery(['1) DELETE n'], ['risk'])).toThrow()
    expect(() =>
      graphSearchNeighborsQuery(['1', '2', '3', '4', '5'], ['risk'])
    ).toThrow()
    expect(graphSearchNeighborsQuery(['1'], ['risk']).params).toEqual({
      seedIds: ['1'],
      terms: ['risk'],
    })
  })
})

describe('concept mentions in answer text', () => {
  const nodes = [
    'Present value',
    'Net present value (NPV)',
    'Value',
    'Risk (market)',
    'Risk (credit)',
    'Discount rate',
    'Concept 42',
  ].map((displayLabel, index) => ({
    id: String(index),
    displayLabel,
  })) as Parameters<typeof selectGraphMentions>[0]

  it('links the longest exact label once, in text order, with its written form', () => {
    const mentions = selectGraphMentions(
      nodes,
      'The Net Present Value sums each present value at the discount rate. Present value again.'
    )
    expect(
      mentions.map(({ node, text, match }) => [node.id, text, match])
    ).toEqual([
      ['1', 'Net Present Value', 'alias'],
      ['0', 'present value', 'label'],
      ['5', 'discount rate', 'label'],
    ])
  })

  it('links singular and plural forms of a label that name one concept', () => {
    const mentions = selectGraphMentions(
      nodes,
      'Present values use discount rates, while risks stay unlinked.'
    )
    expect(
      mentions.map(({ node, text, match }) => [node.id, text, match])
    ).toEqual([
      ['0', 'Present values', 'form'],
      ['5', 'discount rates', 'form'],
    ])
    const german = [
      'Zahlungsstrom',
      'Bank',
      'Forderung',
      'Status',
      'Preis',
    ].map((displayLabel, index) => ({
      id: String(index),
      displayLabel,
    })) as Parameters<typeof selectGraphMentions>[0]
    expect(
      selectGraphMentions(
        german,
        'Banken bewerten Zahlungsströme; eine Förderung ist keine Forderung. Die Statue hat Preise.'
      ).map(({ node, text }) => [node.id, text])
    ).toEqual([
      ['1', 'Banken'],
      ['0', 'Zahlungsströme'],
      ['2', 'Forderung'],
      ['4', 'Preise'],
    ])
  })

  it('never guesses between concepts that share a label head', () => {
    const mentions = selectGraphMentions(
      nodes,
      'Risk and value; Concept 42 is generic.'
    )
    expect(mentions.map(({ node }) => node.id)).toEqual(['2'])
  })

  it('bounds the number of mentions', () => {
    expect(
      selectGraphMentions(nodes, 'value discount rate present value', 2)
    ).toHaveLength(2)
  })
})
