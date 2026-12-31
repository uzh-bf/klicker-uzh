import { describe, expect, it } from 'vitest'
import {
  buildUzhCatalogueLink,
  parseUzhCatalogueLink,
} from '../src/uzhCatalogue.js'

const BASE = 'https://studentservices.uzh.ch/uzh/anonym/vvz/index.html'

describe('parseUzhCatalogueLink', () => {
  it.each([
    ['the documented format', '#/details/2026/003/SM/51144540', 'autumn'],
    ['a spring semester', '#/details/2026/004/SM/51144540', 'spring'],
    [
      'an address copied from the module list',
      '#/modules/list/2026/003/50744984/details/SM/51144540',
      'autumn',
    ],
  ])('reads %s', (_, hash, term) => {
    expect(
      parseUzhCatalogueLink(`${BASE}?sap-client=001&sap-language=DE${hash}`)
    ).toEqual({ moduleId: '51144540', semester: { year: 2026, term } })
  })

  it('reports a link without a semester', () => {
    expect(parseUzhCatalogueLink(`${BASE}#/details/SM/51144540`)).toEqual({
      moduleId: '51144540',
      semester: null,
    })
  })

  it('reads the links that it builds', () => {
    const semester = { year: 2026, term: 'spring' } as const
    expect(
      parseUzhCatalogueLink(buildUzhCatalogueLink('51144540', semester))
    ).toEqual({ moduleId: '51144540', semester })
  })

  it.each([
    ['another host', 'https://example.com/uzh/anonym/vvz/index.html'],
    [
      'a lookalike host',
      'https://studentservices.uzh.ch.example.com/uzh/anonym/vvz/index.html',
    ],
    [
      'a host hidden behind credentials',
      'https://studentservices.uzh.ch@example.com/uzh/anonym/vvz/index.html',
    ],
    [
      'another UZH application',
      'https://studentservices.uzh.ch/uzh/other/index.html',
    ],
    ['a script', 'javascript:alert(1)//'],
  ])('rejects %s', (_, base) => {
    expect(
      parseUzhCatalogueLink(`${base}#/details/2026/003/SM/51144540`)
    ).toBeNull()
  })

  it('rejects pages that are not modules', () => {
    expect(parseUzhCatalogueLink(`${BASE}#/details/P/01097772`)).toBeNull()
    expect(parseUzhCatalogueLink(BASE)).toBeNull()
  })
})
