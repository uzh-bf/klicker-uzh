import { COURSE_PROFILE_MAX_GOALS } from '@klicker-uzh/types'
import { MockLanguageModelV4 } from 'ai/test'
import { describe, expect, test } from 'vitest'
import {
  buildCourseProfileExtraction,
  type CourseProfileProposal,
  extractCourseProfile,
  readCourseDocument,
} from '@/src/services/courseProfileExtraction'

const proposal: CourseProfileProposal = {
  goals: [
    {
      module: ' Kapitalmarkt ',
      text: 'Bewerten von Anleihen',
      bloomLevel: 'evaluate',
      quote: 'Die Studierenden bewerten Kapitalmarktinstrumente',
    },
    {
      module: null,
      text: 'Invented goal',
      bloomLevel: null,
      quote: 'This is not in there',
    },
  ],
  topics: [{ period: 'Woche 1', title: 'Einführung', quote: 'Woche 1' }],
  audience: { text: 'Bachelor', quote: 'Bachelorstudierende im 3. Semester' },
  examFormat: null,
  gradedWork: { rule: 'NO_HELP', quote: null },
}

const document = {
  pages: [
    'Zielgruppe: Bachelorstudierende im 3. Semester',
    'Die Studierenden bewerten Kapital-\nmarktinstrumente.\nWoche 1: Einführung',
  ],
  paginated: true,
}

/** A minimal PDF with one line of text per page. */
function pdf(lines: string[]) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Count ${lines.length} /Kids [${lines
      .map((_, ix) => `${4 + ix * 2} 0 R`)
      .join(' ')}] >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    ...lines.flatMap((line, ix) => {
      const stream = line ? `BT /F1 12 Tf 50 700 Td (${line}) Tj ET` : ''
      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + ix * 2} 0 R >>`,
        `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
      ]
    }),
  ]
  let body = '%PDF-1.4\n'
  const offsets = objects.map((object, ix) => {
    const offset = body.length
    body += `${ix + 1} 0 obj\n${object}\nendobj\n`
    return offset
  })
  const xref = body.length
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  body += offsets
    .map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`)
    .join('')
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`
  return new TextEncoder().encode(body)
}

describe('course profile extraction', () => {
  test('locates quotes across line breaks and reports unsupported proposals', () => {
    const { profile, unsupported } = buildCourseProfileExtraction(
      proposal,
      document
    )

    expect(profile.goals.map((goal) => goal.sourcePage)).toEqual([2, null])
    expect(profile.goals.map((goal) => goal.module)).toEqual([
      'Kapitalmarkt',
      null,
    ])
    expect(profile.audience?.sourcePage).toBe(1)
    // "Woche 1" is too short to prove anything.
    expect(profile.topics[0]?.sourcePage).toBeNull()
    expect(unsupported).toEqual([
      profile.goals[1]?.id,
      profile.topics[0]?.id,
      'gradedWorkRule',
    ])
  })

  test('gives no page for plain text but still checks the quote', () => {
    const { profile, unsupported } = buildCourseProfileExtraction(proposal, {
      pages: [document.pages.join('\n')],
      paginated: false,
    })

    expect(profile.goals[0]?.sourcePage).toBeNull()
    expect(unsupported).not.toContain(profile.goals[0]?.id)
  })

  test('checks the parts of a quote that spans table cells one by one', () => {
    const topic = (quote: string) => ({ period: null, title: 'Topic', quote })
    const { profile, unsupported } = buildCourseProfileExtraction(
      {
        ...proposal,
        goals: [],
        topics: [
          topic('Portfolio theory\nCapital markets'),
          topic('Portfolio theory\nOption pricing'),
        ],
        audience: null,
        gradedWork: { rule: 'STANDARD', quote: null },
      },
      {
        pages: ['Portfolio theory 2h Module 3 Capital markets 4h'],
        paginated: true,
      }
    )

    expect(profile.topics[0]?.sourcePage).toBe(1)
    expect(unsupported).toEqual([profile.topics[1]?.id])
  })

  test('cuts proposals to the limits of a profile', () => {
    const { profile } = buildCourseProfileExtraction(
      {
        ...proposal,
        goals: Array.from({ length: COURSE_PROFILE_MAX_GOALS + 1 }, () => ({
          module: 'm'.repeat(200),
          text: 'a'.repeat(600),
          bloomLevel: null,
          quote: null,
        })),
      },
      document
    )

    expect(profile.goals).toHaveLength(COURSE_PROFILE_MAX_GOALS)
    expect(profile.goals[0]?.module).toHaveLength(120)
    expect(profile.goals[0]?.text).toHaveLength(500)
  })

  test('reads a PDF page by page', async () => {
    const read = await readCourseDocument(
      pdf(['Learning goals', 'Exam format']),
      'application/pdf'
    )

    expect(read).toEqual({
      ok: true,
      document: {
        pages: ['Learning goals', 'Exam format'],
        layout: ['Learning goals', 'Exam format'],
        paginated: true,
      },
    })
  })

  test('puts table cells back into rows and still finds quotes', async () => {
    // Text operators that draw the topic column before the week column.
    const table =
      'Bonds and interest rates) Tj 0 -40 Td (Portfolio theory) Tj ' +
      '-40 40 Td (W1) Tj 0 -40 Td (W2'
    const read = await readCourseDocument(pdf([table]), 'application/pdf')

    if (!read.ok) throw new Error(read.error)
    expect(read.document.layout?.[0]?.split('\n')).toEqual([
      expect.stringMatching(/^W1 {2,}Bonds and interest rates$/),
      expect.stringMatching(/^W2 {2,}Portfolio theory$/),
    ])

    const { unsupported } = buildCourseProfileExtraction(
      {
        ...proposal,
        goals: [],
        topics: [
          {
            period: 'W2',
            title: 'Portfolio theory',
            quote: 'W2 Portfolio theory',
          },
        ],
        audience: null,
        gradedWork: { rule: 'STANDARD', quote: null },
      },
      read.document
    )
    expect(unsupported).toEqual([])
  })

  test.each([
    ['a scanned PDF', pdf(['']), 'application/pdf', 'NO_TEXT'],
    ['a long PDF', pdf(Array(61).fill('x')), 'application/pdf', 'TOO_LONG'],
    ['a broken PDF', new Uint8Array([1, 2]), 'application/pdf', 'UNREADABLE'],
    ['binary text', new Uint8Array([0xff]), 'text/plain', 'UNREADABLE'],
  ] as const)('rejects %s', async (_, bytes, mediaType, error) => {
    await expect(readCourseDocument(bytes, mediaType)).resolves.toEqual({
      ok: false,
      error,
    })
  })

  test('sends the document as user data and checks the submitted proposal', async () => {
    const model = new MockLanguageModelV4({
      doGenerate: {
        content: [
          {
            type: 'tool-call',
            toolCallId: 'submit',
            toolName: 'submit_course_profile',
            input: JSON.stringify(proposal),
          },
        ],
        finishReason: { unified: 'tool-calls', raw: 'tool_calls' },
        usage: {
          inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 },
          outputTokens: { total: 1, text: 1, reasoning: 0 },
        },
        warnings: [],
      },
    })

    const { profile } = await extractCourseProfile(document, { model })

    expect(profile.goals[0]?.sourcePage).toBe(2)
    const [system, user] = model.doGenerateCalls[0]!.prompt
    expect(system?.role).toBe('system')
    expect(JSON.stringify(system)).not.toContain('Bachelorstudierende')
    expect(user?.role).toBe('user')
    expect(JSON.stringify(user)).toContain('Bachelorstudierende')
  })
})
