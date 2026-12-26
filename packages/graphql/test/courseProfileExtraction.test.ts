import { COURSE_PROFILE_MAX_GOALS } from '@klicker-uzh/types'
import { MockLanguageModelV4 } from 'ai/test'
import {
  buildCourseProfileExtraction,
  type CourseProfileProposal,
  extractCourseProfile,
  readCourseDocument,
} from '../src/services/courseProfileExtraction.js'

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
  citedBy: 'page' as const,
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
  test('locates quotes across line breaks and marks unsupported proposals', () => {
    const profile = buildCourseProfileExtraction(
      proposal,
      document,
      'syllabus.pdf'
    )

    const cited = { documentName: 'syllabus.pdf', line: null }
    const found = (page: number) => ({ ...cited, page, status: 'FOUND' })
    const notFound = { ...cited, page: null, status: 'NOT_FOUND' }
    expect(profile.goals.map((goal) => goal.source)).toEqual([
      found(2),
      notFound,
    ])
    expect(profile.goals.map((goal) => goal.module)).toEqual([
      'Kapitalmarkt',
      null,
    ])
    expect(profile.audience?.source).toEqual(found(1))
    // "Woche 1" is too short to prove anything.
    expect(profile.topics[0]?.source).toEqual(notFound)
    expect(profile.gradedWorkSource).toEqual(notFound)
  })

  test('cites a text file by line and pasted text without a place', () => {
    const cite = (citedBy: 'line' | null) =>
      buildCourseProfileExtraction(
        proposal,
        { pages: [document.pages.join('\n\n')], citedBy },
        null
      ).goals[0]?.source

    // The passage starts on the third line and ends on the fourth.
    expect(cite('line')).toMatchObject({ page: null, line: 3, status: 'FOUND' })
    expect(cite(null)).toMatchObject({
      page: null,
      line: null,
      status: 'FOUND',
    })
  })

  test('checks the parts of a quote that spans table cells one by one', () => {
    const topic = (quote: string) => ({ period: null, title: 'Topic', quote })
    const profile = buildCourseProfileExtraction(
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
        citedBy: 'page',
      },
      null
    )

    expect(profile.topics.map(({ source }) => source?.status)).toEqual([
      'FOUND',
      'NOT_FOUND',
    ])
  })

  test('cuts proposals to the limits of a profile', () => {
    const profile = buildCourseProfileExtraction(
      {
        ...proposal,
        goals: Array.from({ length: COURSE_PROFILE_MAX_GOALS + 1 }, () => ({
          module: 'm'.repeat(200),
          text: 'a'.repeat(600),
          bloomLevel: null,
          quote: null,
        })),
      },
      document,
      null
    )

    expect(profile.goals).toHaveLength(COURSE_PROFILE_MAX_GOALS)
    expect(profile.goals[0]?.module).toHaveLength(120)
    expect(profile.goals[0]?.text).toHaveLength(500)
  })

  test('reads a PDF page by page', async () => {
    const read = await readCourseDocument(
      pdf(['Learning goals', 'Exam format']),
      'PDF'
    )

    expect(read).toEqual({
      ok: true,
      document: {
        pages: ['Learning goals', 'Exam format'],
        layout: ['Learning goals', 'Exam format'],
        citedBy: 'page',
      },
    })
  })

  test('puts table cells back into rows and still finds quotes', async () => {
    // Text operators that draw the topic column before the week column.
    const table =
      'Bonds and interest rates) Tj 0 -40 Td (Portfolio theory) Tj ' +
      '-40 40 Td (W1) Tj 0 -40 Td (W2'
    const read = await readCourseDocument(pdf([table]), 'PDF')

    if (!read.ok) throw new Error(read.error)
    expect(read.document.layout?.[0]?.split('\n')).toEqual([
      expect.stringMatching(/^W1 {2,}Bonds and interest rates$/),
      expect.stringMatching(/^W2 {2,}Portfolio theory$/),
    ])

    const { topics } = buildCourseProfileExtraction(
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
      read.document,
      null
    )
    expect(topics[0]?.source).toMatchObject({ page: 1, status: 'FOUND' })
  })

  test.each([
    ['a scanned PDF', pdf(['']), 'PDF', 'NO_TEXT'],
    ['a long PDF', pdf(Array(61).fill('x')), 'PDF', 'TOO_LONG'],
    ['a broken PDF', new Uint8Array([1, 2]), 'PDF', 'UNREADABLE'],
    ['binary text', new Uint8Array([0xff]), 'TEXT', 'UNREADABLE'],
  ] as const)('rejects %s', async (_, bytes, format, error) => {
    await expect(readCourseDocument(bytes, format)).resolves.toEqual({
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

    const profile = await extractCourseProfile(document, 'a.pdf', model)

    expect(profile.goals[0]?.source?.page).toBe(2)
    const [system, user] = model.doGenerateCalls[0]!.prompt
    expect(system?.role).toBe('system')
    expect(JSON.stringify(system)).not.toContain('Bachelorstudierende')
    expect(user?.role).toBe('user')
    expect(JSON.stringify(user)).toContain('Bachelorstudierende')
  })
})
