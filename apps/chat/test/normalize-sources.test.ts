import { describe, expect, test } from 'vitest'
import {
  countDocQueryDocuments,
  isDocQueryToolName,
  normalizeResponseExampleEvidenceFromParts,
  normalizeSourcesFromParts,
} from '../src/lib/sources/normalizeSources'

function toolCallPart(toolName: string, result: unknown, isError = false) {
  return { type: 'tool-call', toolName, result, isError }
}

function answerSource(number: number) {
  return {
    expert: 'Prof. Muster',
    source_url: `https://example.com/doc-${number}.pdf`,
    file_name: `doc-${number}.pdf`,
    page_number: number,
  }
}

describe('resource citation provenance', () => {
  test('keeps distinct answer-mode uploads while deduplicating repeated sources', () => {
    const sources = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', {
        sources: ['first', 'second', 'first'].map((resource) => ({
          source_url: `https://api.example.org/api/ingestion/resources/${resource}/versions/1`,
          file_name: 'Shared title',
          page_number: 2,
        })),
      }),
    ])
    expect(sources).toHaveLength(2)
    expect(new Set(sources.map((source) => source.id)).size).toBe(2)
    expect(sources.map((source) => source.index)).toEqual([1, 2])
    expect(sources.every((source) => source.url === undefined)).toBe(true)
  })

  test('keeps same-title non-link resources distinct', () => {
    const sources = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', {
        mode: 'documents',
        sources: ['urn:source:first', 'urn:source:second'].map((reference) => ({
          reference,
          title: 'Shared title',
          chunks: [],
        })),
      }),
    ])
    expect(sources).toHaveLength(2)
    expect(new Set(sources.map((source) => source.id)).size).toBe(2)
    expect(sources.every((source) => source.url === undefined)).toBe(true)
  })

  test.each([
    'https://example.org/course?lang=en#overview',
    'https://example.org/material.pdf?edition=2#page=4',
  ])('preserves the original linked URL %s', (reference) => {
    const sources = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', {
        mode: 'documents',
        sources: [{ reference, display_name: 'Course material', chunks: [] }],
      }),
    ])
    expect(sources).toHaveLength(1)
    expect(sources[0]).toMatchObject({
      title: 'Course material',
      url: reference,
    })
  })

  test.each([
    'http://backend.stg.svc.cluster.local:3000/api/ingestion/resources/item/versions/3',
    'http://backend.stg.svc:3000/document',
    'https://api.example.org/api/ingestion/resources/item/versions/3',
  ])('renders a named ingestion source without a link: %s', (reference) => {
    const sources = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', {
        mode: 'documents',
        sources: [{ reference, title: 'Uploaded material', chunks: [] }],
      }),
    ])
    expect(sources).toHaveLength(1)
    expect(sources[0]?.title).toBe('Uploaded material')
    expect(sources[0]?.url).toBeUndefined()
  })

  test('does not turn an unnamed ingestion version into a source title', () => {
    expect(
      normalizeSourcesFromParts([
        toolCallPart('KB_doc_query', {
          mode: 'documents',
          sources: [
            {
              reference:
                'https://api.example.org/api/ingestion/resources/item/versions/3',
              chunks: [],
            },
          ],
        }),
      ])
    ).toEqual([])
  })

  test('keeps an unnamed ingestion source with a chunk out of the citation list', () => {
    const reference =
      'https://api.example.org/api/ingestion/resources/item/versions/3'
    // The retrieved chunks still render from the raw payload, but the entry
    // must not gain a citation index or a participant-facing origin link.
    expect(
      normalizeSourcesFromParts([
        toolCallPart('KB_doc_query', {
          mode: 'documents',
          sources: [
            {
              reference,
              chunks: [{ content: 'Synthetic excerpt', page_number: 4 }],
            },
          ],
        }),
      ])
    ).toEqual([])
  })

  test('also suppresses ingestion links in persisted answer-mode payloads', () => {
    const sources = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', {
        sources: [
          {
            source_url:
              'https://api.example.org/api/ingestion/resources/item/versions/3',
            file_name: 'Uploaded material.pdf',
            display_name: 'Accepted source name',
            source_type: 'pdf',
          },
        ],
      }),
    ])
    expect(sources).toHaveLength(1)
    expect(sources[0]?.title).toBe('Accepted source name')
    expect(sources[0]?.url).toBeUndefined()
  })
})

describe('isDocQueryToolName', () => {
  test('matches the MCP-namespaced tool name', () => {
    expect(isDocQueryToolName('KB_doc_query')).toBe(true)
  })

  test('matches the bare tool name', () => {
    expect(isDocQueryToolName('doc_query')).toBe(true)
  })

  // `toSafeToolName` appends 8 hex characters of a sha256 when two servers
  // expose the same tool name, or when the namespaced name exceeds 64 chars.
  test('matches the hash-disambiguated tool name', () => {
    expect(isDocQueryToolName('KB_doc_query_1a2b3c4d')).toBe(true)
    expect(isDocQueryToolName('doc_query_deadbeef')).toBe(true)
  })

  test('rejects unrelated tool names', () => {
    expect(isDocQueryToolName('doc_query_helper')).toBe(false)
    expect(isDocQueryToolName('some_other_tool')).toBe(false)
  })

  test('rejects a suffix that is not an 8-character hash', () => {
    expect(isDocQueryToolName('KB_doc_query_1a2b3c4')).toBe(false)
    expect(isDocQueryToolName('KB_doc_query_1a2b3c4de')).toBe(false)
    expect(isDocQueryToolName('KB_doc_query_1a2b3c4g')).toBe(false)
  })
})

describe('normalizeSourcesFromParts', () => {
  test('returns [] for an empty parts array', () => {
    expect(normalizeSourcesFromParts([])).toEqual([])
  })

  test('normalizes generated-card sources into the shared citation set', () => {
    const result = normalizeSourcesFromParts([
      toolCallPart('generate_cards', {
        status: 'partial',
        completed: 1,
        total: 2,
        candidates: [
          {
            candidateId: 'candidate-1',
            sources: [
              {
                sourceId: 'source-1',
                chunkId: 'chunk-1',
                title: 'Lecture 1',
                url: 'https://example.com/lecture-1.pdf',
                page: 4,
              },
            ],
          },
        ],
      }),
    ])

    expect(result).toEqual([
      {
        id: 'candidate:candidate-1:source-1',
        index: 1,
        type: 'document',
        title: 'Lecture 1',
        page: 4,
        url: 'https://example.com/lecture-1.pdf#page=4',
        elementReference: {
          sourceId: 'source-1',
          kind: 'DOCUMENT',
          title: 'Lecture 1',
          canonicalUrl: 'https://example.com/lecture-1.pdf',
          chunkIds: ['chunk-1'],
          locators: [{ type: 'PAGE_RANGE', pageFrom: 4, pageTo: 4 }],
        },
      },
    ])
  })

  test('keeps grouped disjoint locators as one generated-card source', () => {
    const result = normalizeSourcesFromParts([
      toolCallPart('generate_cards', {
        candidates: [
          {
            candidateId: 'candidate-1',
            sources: [
              {
                sourceId: 'script',
                kind: 'DOCUMENT',
                title: 'Course script',
                canonicalUrl: 'https://example.com/script.pdf',
                chunkIds: ['chunk-1', 'chunk-7'],
                locators: [
                  {
                    type: 'PAGE_RANGE',
                    pageFrom: 1,
                    pageTo: 4,
                    labelFrom: 'i',
                    labelTo: 'iv',
                  },
                  { type: 'PAGE_RANGE', pageFrom: 7, pageTo: 9 },
                ],
              },
            ],
          },
        ],
      }),
    ])

    expect(result).toEqual([
      {
        id: 'candidate:candidate-1:script',
        index: 1,
        type: 'document',
        title: 'Course script',
        page: 1,
        labeledPage: 'i',
        url: 'https://example.com/script.pdf#page=1',
        elementReference: {
          sourceId: 'script',
          kind: 'DOCUMENT',
          title: 'Course script',
          canonicalUrl: 'https://example.com/script.pdf',
          chunkIds: ['chunk-1', 'chunk-7'],
          locators: [
            {
              type: 'PAGE_RANGE',
              pageFrom: 1,
              pageTo: 4,
              labelFrom: 'i',
              labelTo: 'iv',
            },
            { type: 'PAGE_RANGE', pageFrom: 7, pageTo: 9 },
          ],
        },
      },
    ])
    expect(JSON.stringify(result)).not.toContain('excerpt')
  })

  test('does not qualify sources from a failed generated-card result', () => {
    const result = normalizeSourcesFromParts([
      toolCallPart('generate_cards', {
        status: 'error',
        completed: 0,
        total: 1,
        candidates: [
          {
            candidateId: 'candidate-1',
            sources: [
              {
                sourceId: 'source-1',
                chunkId: 'chunk-1',
                title: 'Lecture 1',
              },
            ],
          },
        ],
      }),
    ])

    expect(result).toEqual([])
  })

  test('answer mode happy path', () => {
    const result = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', {
        answer: 'Some answer text.',
        sources_used: 1,
        sources: [
          {
            expert: 'Prof. Muster',
            source_url: 'https://example.com/course/lecture-01.pdf',
            source_type: 'pdf',
            file_name: 'lecture-01.pdf',
            page_number: 3,
            labeled_page_number: '3',
          },
        ],
      }),
    ])

    expect(result).toEqual([
      {
        id: 'url:https://example.com/course/lecture-01.pdf|3|3',
        index: 1,
        type: 'document',
        title: 'lecture-01.pdf',
        page: 3,
        labeledPage: '3',
        url: 'https://example.com/course/lecture-01.pdf',
      },
    ])
  })

  test('drops "N/A" fields and falls back to the expert name as title', () => {
    const result = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', {
        answer: 'Some answer text.',
        sources_used: 1,
        sources: [
          {
            expert: 'Prof. Muster',
            source_url: 'N/A',
            source_type: 'N/A',
            file_name: 'N/A',
            page_number: 'N/A',
            labeled_page_number: 'N/A',
          },
        ],
      }),
    ])

    expect(result).toEqual([
      {
        id: 'title:Prof. Muster||',
        index: 1,
        type: 'document',
        title: 'Prof. Muster',
      },
    ])
  })

  test('parses a result that arrives as a JSON string', () => {
    const result = normalizeSourcesFromParts([
      toolCallPart(
        'KB_doc_query',
        JSON.stringify({
          answer: 'text',
          sources_used: 1,
          sources: [
            {
              expert: 'Prof. Muster',
              source_url: 'https://example.com/a.pdf',
              source_type: 'pdf',
              file_name: 'a.pdf',
              page_number: 1,
            },
          ],
        })
      ),
    ])

    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({ title: 'a.pdf', page: 1 })
  })

  test('parses a result that arrives as an already-parsed object', () => {
    const result = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', {
        answer: 'text',
        sources_used: 1,
        sources: [
          {
            expert: 'Prof. Muster',
            source_url: 'https://example.com/b.pdf',
            source_type: 'pdf',
            file_name: 'b.pdf',
            page_number: 2,
          },
        ],
      }),
    ])

    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({ title: 'b.pdf', page: 2 })
  })

  test('documents mode with excerpt and page from the first chunk', () => {
    const result = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', {
        mode: 'documents',
        summary: { count: 1 },
        sources: [
          {
            reference: 'lecture-02.pdf',
            reference_type: 'pdf',
            source_type: 'document',
            expert_id: 'expert-1',
            title: 'Lecture 02',
            chunks: [
              {
                content: 'This is the relevant excerpt text from the chunk.',
                page_number: 5,
                labeled_page_number: '5',
              },
            ],
          },
        ],
      }),
    ])

    expect(result).toEqual([
      {
        id: 'url:lecture-02.pdf|5|5',
        index: 1,
        type: 'document',
        title: 'Lecture 02',
        page: 5,
        labeledPage: '5',
        excerpt: 'This is the relevant excerpt text from the chunk.',
      },
    ])
  })

  test('documents mode preserves structured video citation metadata', () => {
    const result = normalizeSourcesFromParts([
      toolCallPart('IW_doc_query', {
        mode: 'documents',
        sources: [
          {
            reference: 'urn:video-ingestion:sha256:video#t=42.0,59.0',
            reference_type: 'url',
            source_type: 'video',
            expert_id: 'IuW Video',
            title: 'Lecture 1 — 0:42–0:59',
            video_name: 'lecture-01.mp4',
            display_name: 'Lecture 1',
            chunks: [
              {
                content: 'Video context',
                start_sec: 42,
                end_sec: 59,
                representative_frame_sec: 50,
                labeled_page_number: '0:42',
              },
            ],
          },
        ],
      }),
    ])

    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({
      id: 'url:urn:video-ingestion:sha256:video#t=42.0,59.0||0:42|42|59',
      index: 1,
      type: 'video',
      title: 'Lecture 1 — 0:42–0:59',
      labeledPage: '0:42',
      startSec: 42,
      endSec: 59,
      videoPassages: [
        {
          startSec: 42,
          endSec: 59,
          excerpt: 'Video context',
        },
      ],
    })
  })

  test('retains every video passage in retrieval order', () => {
    const result = normalizeSourcesFromParts([
      toolCallPart('IW_doc_query', {
        mode: 'documents',
        sources: [
          {
            reference: 'urn:video-ingestion:sha256:video#t=42.0,59.0',
            source_type: 'video',
            title: 'Lecture 1',
            chunks: [
              { content: 'First passage', start_sec: 42, end_sec: 59 },
              { content: 'Later passage', start_sec: 754, end_sec: 800 },
              { content: 'Unknown end', start_sec: 1200 },
              { content: 'Unsupported without a start', end_sec: 1500 },
              { content: 'Negative start', start_sec: -1, end_sec: 10 },
              {
                content: 'Nonfinite start',
                start_sec: Number.POSITIVE_INFINITY,
              },
            ],
          },
        ],
      }),
    ])

    expect(result[0]).toMatchObject({
      startSec: 42,
      endSec: 59,
      excerpt: 'First passage',
      videoPassages: [
        { startSec: 42, endSec: 59, excerpt: 'First passage' },
        { startSec: 754, endSec: 800, excerpt: 'Later passage' },
        { startSec: 1200, excerpt: 'Unknown end' },
      ],
    })
    expect(result[0]?.videoPassages).toHaveLength(3)
  })

  test('documents mode drops a reversed structured end time', () => {
    const result = normalizeSourcesFromParts([
      toolCallPart('IW_doc_query', {
        mode: 'documents',
        sources: [
          {
            reference: 'urn:video-ingestion:sha256:video#t=42.0,41.0',
            source_type: 'video',
            title: 'Lecture 1',
            chunks: [
              {
                content: 'Video context',
                start_sec: 42,
                end_sec: 41,
                labeled_page_number: '0:42',
              },
            ],
          },
        ],
      }),
    ])

    expect(result[0]).toMatchObject({
      type: 'video',
      startSec: 42,
      labeledPage: '0:42',
    })
    expect(result[0]?.endSec).toBeUndefined()
  })

  test('merges additional passages for the same original source key', () => {
    const result = normalizeSourcesFromParts([
      toolCallPart('IW_doc_query', {
        mode: 'documents',
        sources: [
          {
            reference: 'urn:video-ingestion:sha256:video#t=42.0,59.0',
            source_type: 'video',
            title: 'Lecture 1',
            chunks: [{ content: 'First', start_sec: 42, end_sec: 59 }],
          },
        ],
      }),
      toolCallPart('IW_doc_query', {
        mode: 'documents',
        sources: [
          {
            reference: 'urn:video-ingestion:sha256:video#t=42.0,59.0',
            source_type: 'video',
            title: 'Lecture 1',
            chunks: [
              { content: 'First', start_sec: 42, end_sec: 59 },
              { content: 'Second', start_sec: 75, end_sec: 90 },
            ],
          },
        ],
      }),
    ])

    expect(result.map(({ index, title }) => ({ index, title }))).toEqual([
      { index: 1, title: 'Lecture 1' },
    ])
    expect(result[0]).toMatchObject({
      startSec: 42,
      endSec: 59,
      excerpt: 'First',
      videoPassages: [
        { startSec: 42, endSec: 59, excerpt: 'First' },
        { startSec: 75, endSec: 90, excerpt: 'Second' },
      ],
    })
    expect(result[0]?.id).toBe(
      'url:urn:video-ingestion:sha256:video#t=42.0,59.0|||42|59'
    )
  })

  test('different first video ranges keep the original IDs and indices', () => {
    const reference = 'urn:video-ingestion:sha256:video#t=42.0,59.0'
    const result = normalizeSourcesFromParts([
      toolCallPart('IW_doc_query', {
        mode: 'documents',
        sources: [
          {
            reference,
            source_type: 'video',
            title: 'Lecture 1',
            chunks: [{ content: 'First', start_sec: 42, end_sec: 59 }],
          },
        ],
      }),
      toolCallPart('IW_doc_query', {
        mode: 'documents',
        sources: [
          {
            reference,
            source_type: 'video',
            title: 'Lecture 1',
            chunks: [{ content: 'Later', start_sec: 75, end_sec: 90 }],
          },
        ],
      }),
    ])

    expect(result.map(({ id, index }) => ({ id, index }))).toEqual([
      {
        id: 'url:urn:video-ingestion:sha256:video#t=42.0,59.0|||42|59',
        index: 1,
      },
      {
        id: 'url:urn:video-ingestion:sha256:video#t=42.0,59.0|||75|90',
        index: 2,
      },
    ])
  })

  test('documents mode truncates a long excerpt to ~240 chars', () => {
    const longContent = 'x'.repeat(300)
    const result = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', {
        mode: 'documents',
        sources: [
          {
            reference: 'https://example.com/big-doc.pdf',
            reference_type: 'pdf',
            chunks: [{ content: longContent, page_number: 1 }],
          },
        ],
      }),
    ])

    expect(result[0]?.excerpt?.length).toBeLessThanOrEqual(241)
    expect(result[0]?.title).toBe('big-doc.pdf')
    expect(result[0]?.url).toBe('https://example.com/big-doc.pdf')
  })

  test('garbage JSON string yields no sources', () => {
    const result = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', '{not valid json'),
    ])

    expect(result).toEqual([])
  })

  test('an error payload yields no sources', () => {
    const result = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', { error: 'upstream failure' }),
    ])

    expect(result).toEqual([])
  })

  test('ignores parts with a non-doc_query tool name', () => {
    const result = normalizeSourcesFromParts([
      toolCallPart('KB_other_tool', {
        answer: 'text',
        sources: [
          {
            expert: 'Prof. Muster',
            source_url: 'https://example.com/a.pdf',
            file_name: 'a.pdf',
          },
        ],
      }),
    ])

    expect(result).toEqual([])
  })

  test('does not expose response-example anchors as current answer sources', () => {
    const result = normalizeSourcesFromParts([
      toolCallPart('search_response_examples', {
        degraded: false,
        examples: [
          {
            id: '00000000-0000-4000-8000-000000000001',
            referenceAnswer: 'Example guidance [example-source-1].',
            sourceAnchors: [
              { citationIndex: 1, citationAnchor: 'Synthetic page 4' },
            ],
          },
        ],
      }),
    ])

    expect(result).toEqual([])
  })

  test('ignores tool-call parts flagged as isError', () => {
    const result = normalizeSourcesFromParts([
      toolCallPart(
        'KB_doc_query',
        {
          answer: 'text',
          sources: [
            {
              expert: 'Prof. Muster',
              source_url: 'https://example.com/a.pdf',
              file_name: 'a.pdf',
            },
          ],
        },
        true
      ),
    ])

    expect(result).toEqual([])
  })

  test('dedupes across two doc_query calls and continues numbering', () => {
    const sourceA = {
      expert: 'Prof. Muster',
      source_url: 'https://example.com/a.pdf',
      file_name: 'a.pdf',
      page_number: 1,
    }
    const sourceB = {
      expert: 'Prof. Muster',
      source_url: 'https://example.com/b.pdf',
      file_name: 'b.pdf',
      page_number: 1,
    }

    const result = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', {
        answer: 'first',
        sources: [sourceA, sourceB],
      }),
      toolCallPart('KB_doc_query', {
        answer: 'second',
        // sourceA repeats (same url + page) and must be deduped; sourceC is new
        sources: [
          sourceA,
          {
            expert: 'Prof. Muster',
            source_url: 'https://example.com/c.pdf',
            file_name: 'c.pdf',
            page_number: 1,
          },
        ],
      }),
    ])

    expect(result.map((source) => source.title)).toEqual([
      'a.pdf',
      'b.pdf',
      'c.pdf',
    ])
    expect(result.map((source) => source.index)).toEqual([1, 2, 3])
  })

  test('caps the total number of sources at 99', () => {
    const sources = Array.from({ length: 120 }, (_, i) => answerSource(i))

    const result = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', { answer: 'text', sources }),
    ])

    expect(result).toHaveLength(99)
    expect(result[98]?.index).toBe(99)
  })

  test('numbers a new source from a refined call 21 after twenty earlier sources', () => {
    const firstBatch = Array.from({ length: 20 }, (_, i) => answerSource(i))
    const result = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', { answer: 'first', sources: firstBatch }),
      toolCallPart('KB_doc_query', {
        answer: 'refined',
        // The refined call repeats the first two sources and adds one new.
        sources: [answerSource(0), answerSource(1), answerSource(20)],
      }),
    ])

    expect(result).toHaveLength(21)
    expect(result.map((source) => source.index)).toEqual(
      Array.from({ length: 21 }, (_, i) => i + 1)
    )
    expect(result[0]?.title).toBe('doc-0.pdf')
    expect(result[20]?.title).toBe('doc-20.pdf')
  })

  test('dedupes a repeated source at the cap boundary without admitting past 99', () => {
    const firstBatch = Array.from({ length: 98 }, (_, i) => answerSource(i))
    const result = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', { answer: 'first', sources: firstBatch }),
      toolCallPart('KB_doc_query', {
        answer: 'refined',
        sources: [answerSource(0), answerSource(98), answerSource(99)],
      }),
    ])

    expect(result).toHaveLength(99)
    expect(result[98]?.index).toBe(99)
    expect(result[98]?.title).toBe('doc-98.pdf')
    expect(
      result.filter((source) => source.title === 'doc-0.pdf')
    ).toHaveLength(1)
    expect(result.some((source) => source.title === 'doc-99.pdf')).toBe(false)
  })

  test('keeps candidate citations beyond the compact doc-query cap', () => {
    const sources = Array.from({ length: 20 }, (_, i) => ({
      sourceId: `source-${i}`,
      chunkId: `chunk-${i}`,
      title: `Card source ${i}`,
    }))

    const result = normalizeSourcesFromParts([
      toolCallPart('generate_cards', {
        candidates: [{ candidateId: 'candidate-1', sources }],
      }),
    ])

    expect(result).toHaveLength(20)
    expect(result[19]).toMatchObject({
      id: 'candidate:candidate-1:source-19',
      index: 20,
    })
  })

  test('accepts page_number as a numeric string', () => {
    const result = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', {
        answer: 'text',
        sources: [
          {
            expert: 'Prof. Muster',
            source_url: 'https://example.com/a.pdf',
            file_name: 'a.pdf',
            page_number: '7',
          },
        ],
      }),
    ])

    expect(result[0]?.page).toBe(7)
  })

  test('unwraps the MCP CallToolResult envelope with JSON text content', () => {
    // Production shape: @ai-sdk/mcp without an outputSchema returns the raw
    // CallToolResult envelope, whose text content holds the doc_query JSON.
    const payload = {
      answer: 'text',
      sources_used: 1,
      sources: [
        {
          expert: 'math',
          source_url: 'https://example.com/kapitel-4.pdf',
          source_type: 'pdf',
          file_name: 'kapitel-4.pdf',
          page_number: 4,
        },
      ],
    }

    const result = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', {
        content: [{ type: 'text', text: JSON.stringify(payload) }],
        isError: false,
      }),
    ])

    expect(result).toHaveLength(1)
    expect(result[0]?.title).toBe('kapitel-4.pdf')
    expect(result[0]?.page).toBe(4)
  })

  test('prefers structuredContent over text content in the envelope', () => {
    const result = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', {
        content: [{ type: 'text', text: '{"answer":"stale","sources":[]}' }],
        structuredContent: {
          answer: 'text',
          sources: [
            {
              expert: 'math',
              file_name: 'from-structured.pdf',
              page_number: 2,
            },
          ],
        },
      }),
    ])

    expect(result).toHaveLength(1)
    expect(result[0]?.title).toBe('from-structured.pdf')
  })

  test('unwraps the structuredContent result wrapper', () => {
    const result = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', {
        content: [{ type: 'text', text: '{"mode":"documents","sources":[]}' }],
        structuredContent: {
          result: JSON.stringify({
            mode: 'documents',
            sources: [
              {
                reference: 'urn:video-ingestion:sha256:video#t=42.0,59.0',
                source_type: 'video',
                title: 'Lecture 1',
                chunks: [
                  { content: 'Video context', start_sec: 42, end_sec: 59 },
                ],
              },
            ],
          }),
        },
      }),
    ])

    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({
      type: 'video',
      title: 'Lecture 1',
      startSec: 42,
      endSec: 59,
    })
  })

  test('normalizes the sanitized opaque reference in the nested envelope', () => {
    const result = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', {
        content: [{ type: 'text', text: '{"mode":"documents"}' }],
        structuredContent: {
          result: JSON.stringify({
            mode: 'documents',
            sources: [
              {
                reference: 'document-0123456789abcdef',
                chunks: [{ content: 'Synthetic excerpt', page_number: 6 }],
              },
            ],
          }),
        },
      }),
    ])

    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({
      title: 'Document',
      page: 6,
      excerpt: 'Synthetic excerpt',
    })
    expect(result[0]?.url).toBeUndefined()
    expect(result[0]?.id).toMatch(/^url:document-[0-9a-f]{16}\|6\|$/)
  })

  test('counts documents once rather than counting chunks or rendered cards', () => {
    expect(
      countDocQueryDocuments({
        mode: 'documents',
        sources: [
          {
            reference: 'document-0123456789abcdef',
            chunks: [
              { content: 'first', page_number: 1 },
              { content: 'second', page_number: 2 },
            ],
          },
          {
            reference: 'document-fedcba9876543210',
            title: 'Empty synthetic document',
            chunks: [],
          },
        ],
      })
    ).toBe(1)
  })

  test('envelope with non-JSON text content yields no sources', () => {
    const result = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', {
        content: [{ type: 'text', text: 'plain text, not JSON' }],
      }),
    ])

    expect(result).toEqual([])
  })

  // `source_url` is untrusted external input that the source card renders
  // straight into an `href`, so only http(s) may become a link target. The
  // card must still appear — dropping the source entirely would hide material
  // the answer cites.
  test.each([
    ['javascript:', 'javascript:alert(1)'],
    ['data:', 'data:text/html,<script>alert(1)</script>'],
    ['relative path', '/files/lecture-01.pdf'],
  ])('answer mode keeps the card but drops a %s source_url', (_label, sourceUrl) => {
    const result = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', {
        answer: 'text',
        sources: [{ file_name: 'lecture-01.pdf', source_url: sourceUrl }],
      }),
    ])

    expect(result).toHaveLength(1)
    expect(result[0]?.title).toBe('lecture-01.pdf')
    expect(result[0]?.url).toBeUndefined()
  })

  // `source_type` is a free-text label from the doc_query pipeline, and the
  // type it maps to decides both the card icon and which of the two grids in
  // `SourcesSection` the card lands in. Every other fixture here is a
  // document, so these cover the remaining branches of `inferSourceType`.
  test.each([
    ['video', 'video', 'video'],
    ['youtube', 'youtube', 'video'],
    ['image', 'image', 'image'],
    ['figure', 'figure', 'image'],
    ['mixed case', 'Video Recording', 'video'],
  ])('maps a %s source_type to the %s type', (_label, sourceType, expected) => {
    const result = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', {
        answer: 'text',
        sources: [
          {
            file_name: 'vorlesung-04.mp4',
            source_type: sourceType,
            source_url: 'https://example.com/vorlesung-04.mp4',
          },
        ],
      }),
    ])

    expect(result[0]?.type).toBe(expected)
  })

  // A URL whose last path segment carries no file extension is a page to open,
  // not a document to cite by name.
  test('maps an extensionless url to the link type', () => {
    const result = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', {
        answer: 'text',
        sources: [
          {
            expert: 'Course wiki',
            source_url: 'https://example.com/wiki/expected-value',
          },
        ],
      }),
    ])

    expect(result[0]?.type).toBe('link')
    expect(result[0]?.title).toBe('expected-value')
  })

  test('answer mode keeps an https source_url as the link target', () => {
    const result = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', {
        answer: 'text',
        sources: [
          {
            file_name: 'lecture-01.pdf',
            source_url: 'https://example.com/lecture-01.pdf',
          },
        ],
      }),
    ])

    expect(result[0]?.url).toBe('https://example.com/lecture-01.pdf')
  })

  test('keeps display deduplication independent from capture lineage', () => {
    const sharedLineage = {
      source_id: '33ec1c89-f892-4ab6-97cb-27ed037ec33d',
      chunk_id: 'chunk-7',
      content_hash: 'b'.repeat(64),
      citation_anchor: 'page=7',
    }
    const result = normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', {
        answer: 'text',
        sources: [
          {
            ...sharedLineage,
            file_name: 'lecture-01.pdf',
            source_url: 'https://example.com/lecture-01.pdf',
          },
          {
            ...sharedLineage,
            file_name: 'course-notes.html',
            source_url: 'https://example.com/course-notes.html',
          },
        ],
      }),
    ])

    expect(result.map(({ id }) => id)).toEqual([
      'url:https://example.com/lecture-01.pdf||',
      'url:https://example.com/course-notes.html||',
    ])
  })
})

describe('normalizeResponseExampleEvidenceFromParts', () => {
  const sourceId = '33ec1c89-f892-4ab6-97cb-27ed037ec33d'
  const contentHash = 'b'.repeat(64)

  test('returns only complete lineage cited by the final Markdown answer', () => {
    const parts = [
      toolCallPart('KB_doc_query', {
        answer: 'Some answer text.',
        sources: [
          {
            expert: 'Course source',
            file_name: 'lecture-01.pdf',
            source_id: sourceId,
            chunk_id: 'chunk-7',
            content_hash: contentHash,
            citation_anchor: 'page=7',
          },
          {
            expert: 'Unused source',
            file_name: 'lecture-02.pdf',
            source_id: 'b3ef3f06-ab00-4ff3-9ca2-c24cab723af3',
            chunk_id: 'chunk-9',
            content_hash: 'c'.repeat(64),
            citation_anchor: 'page=9',
          },
        ],
      }),
    ]

    expect(
      normalizeResponseExampleEvidenceFromParts(
        parts,
        'The relevant explanation is grounded here. [1]'
      )
    ).toEqual([
      {
        citationIndex: 1,
        sourceId,
        chunkId: 'chunk-7',
        contentHash,
        citationAnchor: 'page=7',
      },
    ])
  })

  test('reads documents-mode lineage from the cited source chunk', () => {
    const parts = [
      toolCallPart('KB_doc_query', {
        mode: 'documents',
        sources: [
          {
            reference: 'lecture-01.pdf',
            source_type: 'pdf',
            source_id: sourceId,
            chunks: [
              {
                chunk_id: 'chunk-7',
                content_hash: contentHash,
                citation_anchor: 'page=7',
                content: 'Relevant excerpt',
              },
            ],
          },
        ],
      }),
    ]

    expect(
      normalizeResponseExampleEvidenceFromParts(parts, 'Answer [1]')
    ).toEqual([
      {
        citationIndex: 1,
        sourceId,
        chunkId: 'chunk-7',
        contentHash,
        citationAnchor: 'page=7',
      },
    ])
  })

  test('withholds capture for video locators unsupported by saved examples', () => {
    const parts = [
      toolCallPart('IW_doc_query', {
        mode: 'documents',
        sources: [
          {
            reference: 'urn:video:synthetic#t=754.0,800.0',
            source_type: 'video',
            source_id: sourceId,
            chunks: [
              {
                chunk_id: 'earlier-chunk',
                content_hash: contentHash,
                citation_anchor: 'timestamp=0:00',
                content: 'Earlier passage',
                start_sec: 0,
                end_sec: 754,
              },
              {
                chunk_id: 'chunk-12',
                content_hash: contentHash,
                citation_anchor: 'timestamp=12:34',
                content: 'Relevant video excerpt',
                start_sec: 754,
                end_sec: 800,
              },
            ],
          },
        ],
      }),
    ]

    expect(
      normalizeResponseExampleEvidenceFromParts(parts, '[1, T. 12:34]')
    ).toBeNull()
    expect(
      normalizeResponseExampleEvidenceFromParts(parts, '[1] [1, t. 12:34]')
    ).toBeNull()
    expect(
      normalizeResponseExampleEvidenceFromParts(
        parts,
        'Literal `[1, t. 12:34]`, evidence [1].'
      )?.[0]?.chunkId
    ).toBe('earlier-chunk')
  })

  test('fails closed for missing lineage or an unresolved citation', () => {
    const parts = [
      toolCallPart('KB_doc_query', {
        sources: [{ expert: 'Course source', file_name: 'lecture.pdf' }],
      }),
    ]

    expect(
      normalizeResponseExampleEvidenceFromParts(parts, 'Answer [1]')
    ).toBeNull()
    expect(
      normalizeResponseExampleEvidenceFromParts(parts, 'Answer [2]')
    ).toBeNull()
    expect(
      normalizeResponseExampleEvidenceFromParts(parts, 'Answer')
    ).toBeNull()
  })
})

// The retrieval payload carries no relevance score or rank, so the card has to
// summarize what came back with the page envelope of the returned chunks.
describe('retrieved page envelope', () => {
  function documentSource(chunks: Array<Record<string, unknown>>) {
    return normalizeSourcesFromParts([
      toolCallPart('KB_doc_query', {
        mode: 'documents',
        sources: [
          {
            reference: 'https://example.org/vorlesung-05.pdf',
            title: 'Vorlesung 5 – Risk Measures',
            chunks: chunks.map((chunk) => ({ content: 'Synthetic', ...chunk })),
          },
        ],
      }),
    ])
  }

  test('derives the envelope from every chunk, not only the first', () => {
    const result = documentSource([
      { page_number: 6, labeled_page_number: '6' },
      { page_number: 12, labeled_page_number: '12' },
      { page_number: 89, labeled_page_number: '89' },
    ])

    expect(result[0]).toMatchObject({
      page: 6,
      pageEnd: 89,
      labeledPage: '6',
      labeledPageEnd: '89',
    })
  })

  test('keeps the lowest retrieved page as the navigation anchor', () => {
    const result = documentSource([
      { page_number: 12, labeled_page_number: '12' },
      { page_number: 6, labeled_page_number: '6' },
      { page_number: 89, labeled_page_number: '89' },
    ])

    expect(result[0]).toMatchObject({
      page: 6,
      pageEnd: 89,
      labeledPage: '6',
      labeledPageEnd: '89',
    })
  })

  test('keeps a single-page source single', () => {
    const result = documentSource([
      { page_number: 7, labeled_page_number: '7' },
    ])

    expect(result[0]).toMatchObject({ page: 7, labeledPage: '7' })
    expect(result[0]?.pageEnd).toBeUndefined()
    expect(result[0]?.labeledPageEnd).toBeUndefined()
  })

  test('collapses an envelope whose extremes tie', () => {
    const result = documentSource([
      { page_number: 4, labeled_page_number: '4' },
      { page_number: 4, labeled_page_number: '4' },
    ])

    expect(result[0]).toMatchObject({ page: 4, labeledPage: '4' })
    expect(result[0]?.pageEnd).toBeUndefined()
    expect(result[0]?.labeledPageEnd).toBeUndefined()
  })

  test('keeps a non-numeric label single', () => {
    const result = documentSource([
      { page_number: 6, labeled_page_number: 'Kapitel IV' },
      { page_number: 12, labeled_page_number: 'Kapitel VII' },
    ])

    expect(result[0]).toMatchObject({
      page: 6,
      pageEnd: 12,
      labeledPage: 'Kapitel IV',
    })
    expect(result[0]?.labeledPageEnd).toBeUndefined()
  })

  test('keeps labels single when only some of them are numeric', () => {
    const result = documentSource([
      { page_number: 6, labeled_page_number: '6' },
      { page_number: 12, labeled_page_number: 'Anhang' },
    ])

    expect(result[0]?.labeledPage).toBe('6')
    expect(result[0]?.labeledPageEnd).toBeUndefined()
  })

  test('ignores an N/A chunk label and keeps the physical envelope', () => {
    const result = documentSource([
      { page_number: 6, labeled_page_number: 'N/A' },
      { page_number: 12, labeled_page_number: 'N/A' },
    ])

    expect(result[0]).toMatchObject({ page: 6, pageEnd: 12 })
    expect(result[0]?.labeledPage).toBeUndefined()
    expect(result[0]?.labeledPageEnd).toBeUndefined()
  })

  test('keeps the dedupe identity tied to the start page', () => {
    const first = documentSource([
      { page_number: 6, labeled_page_number: '6' },
      { page_number: 89, labeled_page_number: '89' },
    ])
    const second = documentSource([
      { page_number: 6, labeled_page_number: '6' },
      { page_number: 12, labeled_page_number: '12' },
    ])

    expect(first[0]?.id).toBe(second[0]?.id)
  })
})
