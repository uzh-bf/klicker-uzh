import { createServer } from 'node:net'
import { describe, expect, it, vi } from 'vitest'
import { LECTURER_MCP_TOKEN_PURPOSE } from '../src/auth.js'
import { getLecturerCapabilities } from '../src/capabilities.js'
import type { CourseContentService } from '../src/courseContent.js'
import { signLecturerJwt } from '../src/jwt.js'
import { createLecturerMcpServer } from '../src/server.js'
import type { LecturerReadService } from '../src/service.js'
import { LECTURER_MCP_TOOL_NAMES } from '../src/toolPolicy.js'

type JsonSchemaProperty = {
  default?: unknown
  maximum?: number
  minimum?: number
}

type McpTool = {
  inputSchema: {
    properties?: Record<string, JsonSchemaProperty>
    required?: string[]
  }
  name: string
}

type JsonRpcResponse = {
  error?: { code: number; message: string }
  result?: Record<string, unknown>
}

const PROTOCOL_VERSION = '2026-07-28'
const settings = {
  host: '127.0.0.1',
  jwtIssuer: 'synthetic-test-issuer',
  jwtSecret: 'synthetic-test-secret',
  mcpEndpoint: '/mcp' as const,
  port: 0,
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer()
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', () => {
      const address = probe.address()
      probe.close(() =>
        typeof address === 'object' && address
          ? resolve(address.port)
          : reject(new Error('no port'))
      )
    })
  })
}

function syntheticToken(scope: string) {
  return signLecturerJwt(
    {
      purpose: LECTURER_MCP_TOKEN_PURPOSE,
      role: 'USER',
      scope,
      sub: 'synthetic-lecturer',
    },
    settings.jwtSecret,
    { expiresIn: '5m', issuer: settings.jwtIssuer }
  )
}

async function startServer(service: Partial<LecturerReadService>) {
  const port = await freePort()
  const server = createLecturerMcpServer(
    { ...settings, port },
    service as LecturerReadService & CourseContentService
  )
  await server.start({
    httpStream: { endpoint: '/mcp', host: '127.0.0.1', port },
    transportType: 'httpStream',
  })
  let nextId = 1

  // Stateless 2026-07-28 request: no initialize handshake, the protocol
  // version and client capabilities travel in every request's _meta.
  async function rpc(
    method: string,
    params: Record<string, unknown>,
    token: string | null
  ): Promise<{ body: JsonRpcResponse | null; status: number }> {
    const name =
      method === 'tools/call' ? (params.name as string | undefined) : undefined
    const response = await fetch(`http://127.0.0.1:${port}/mcp`, {
      body: JSON.stringify({
        id: nextId++,
        jsonrpc: '2.0',
        method,
        params: {
          ...params,
          _meta: {
            'io.modelcontextprotocol/clientCapabilities': {},
            'io.modelcontextprotocol/clientInfo': {
              name: 'synthetic-lecturer-test',
              version: '0.0.0',
            },
            'io.modelcontextprotocol/protocolVersion': PROTOCOL_VERSION,
          },
        },
      }),
      headers: {
        accept: 'application/json, text/event-stream',
        'content-type': 'application/json',
        'mcp-method': method,
        'mcp-protocol-version': PROTOCOL_VERSION,
        ...(name ? { 'mcp-name': name } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      method: 'POST',
    })
    const text = await response.text()
    if (!text) return { body: null, status: response.status }
    const payload = response.headers
      .get('content-type')
      ?.includes('text/event-stream')
      ? text
          .split('\n')
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trim())
          .at(-1)
      : text
    return {
      body: payload ? (JSON.parse(payload) as JsonRpcResponse) : null,
      status: response.status,
    }
  }

  return { rpc, stop: () => server.stop() }
}

function findTool(tools: McpTool[], name: string): McpTool {
  const tool = tools.find((candidate) => candidate.name === name)
  if (!tool) throw new Error(`The server did not register ${name}`)
  return tool
}

describe('lecturer MCP capabilities', () => {
  it('advertises service metadata and policy summaries for every tool', () => {
    const capabilities = getLecturerCapabilities({ mcpEndpoint: '/mcp' })

    expect(capabilities).toMatchObject({
      service: 'mcp-lecturer',
      version: '0.1.0',
      transport: 'httpStream',
      endpoint: '/mcp',
      autonomousWrites: false,
      proposalRequiredForWrites: true,
      humanConfirmationRequiredForWrites: true,
    })
    expect(capabilities.tools.map((tool) => tool.name)).toEqual(
      LECTURER_MCP_TOOL_NAMES
    )
    expect(capabilities.tools.every((tool) => tool.readOnly)).toBe(true)
    expect(
      capabilities.tools.find(
        (tool) => tool.name === 'klicker_lecturer_capabilities'
      )
    ).toMatchObject({
      annotations: { readOnlyHint: true },
      category: 'meta',
      rbacScope: ['manage:read'],
      requiresHumanConfirmation: false,
      solutionExposure: 'none',
    })
    expect(
      capabilities.tools.find(
        (tool) => tool.name === 'klicker_lecturer_element_create_draft_proposal'
      )
    ).toMatchObject({
      annotations: { readOnlyHint: true },
      category: 'proposal',
      rbacScope: ['manage:draft'],
      requiresHumanConfirmation: true,
      solutionExposure: 'lecturer-owned',
    })
  })

  it('registers argument schemas and rejects invalid calls before dispatch', async () => {
    const listCourses = vi.fn(async () => ({ courses: [] }))
    const { rpc, stop } = await startServer({ listCourses })
    const token = await syntheticToken('manage:read manage:draft')

    try {
      const listed = await rpc('tools/list', {}, token)
      const tools = (listed.body?.result?.tools ?? []) as McpTool[]
      expect(tools.map((tool) => tool.name)).toEqual(
        expect.arrayContaining([
          'klicker_lecturer_course_list',
          'klicker_lecturer_course_get',
        ])
      )

      const courseList = findTool(tools, 'klicker_lecturer_course_list')
      expect(courseList.inputSchema.properties?.limit).toMatchObject({
        default: 10,
        maximum: 20,
        minimum: 1,
      })

      const courseGet = findTool(tools, 'klicker_lecturer_course_get')
      expect(courseGet.inputSchema.required).toEqual(['courseId'])

      const called = await rpc(
        'tools/call',
        { arguments: {}, name: 'klicker_lecturer_course_list' },
        token
      )
      expect(called.body?.error).toBeUndefined()
      expect(listCourses).toHaveBeenCalledWith(
        { includeArchived: false, limit: 10 },
        expect.objectContaining({ userId: 'synthetic-lecturer' })
      )

      for (const limit of [0, 21]) {
        const invalid = await rpc(
          'tools/call',
          { arguments: { limit }, name: 'klicker_lecturer_course_list' },
          token
        )
        // Input validation failures come back as tool errors the model can read
        // and correct, as the current MCP revision prescribes.
        expect(invalid.body?.result?.isError).toBe(true)
      }
      const missing = await rpc(
        'tools/call',
        { arguments: {}, name: 'klicker_lecturer_course_get' },
        token
      )
      expect(missing.body?.result?.isError).toBe(true)
      expect(listCourses).toHaveBeenCalledTimes(1)
    } finally {
      await stop()
    }
  })

  it('refuses requests without a valid lecturer token', async () => {
    const { rpc, stop } = await startServer({})

    try {
      const anonymous = await rpc('tools/list', {}, null)
      expect(anonymous.status).toBe(401)

      const forged = await signLecturerJwt(
        {
          purpose: LECTURER_MCP_TOKEN_PURPOSE,
          role: 'USER',
          scope: 'manage:read',
          sub: 'x',
        },
        'another-secret',
        { expiresIn: '5m', issuer: settings.jwtIssuer }
      )
      expect((await rpc('tools/list', {}, forged)).status).toBe(401)
    } finally {
      await stop()
    }
  })

  it('hides and refuses drafting tools for a read-only token', async () => {
    const { rpc, stop } = await startServer({})
    const token = await syntheticToken('manage:read')

    try {
      const listed = await rpc('tools/list', {}, token)
      const names = ((listed.body?.result?.tools ?? []) as McpTool[]).map(
        (tool) => tool.name
      )
      expect(names).toContain('klicker_lecturer_course_list')
      expect(names).not.toContain('klicker_lecturer_question_draft')

      const call = await rpc(
        'tools/call',
        {
          arguments: { prompt: 'x' },
          name: 'klicker_lecturer_question_draft',
        },
        token
      )
      expect(call.body?.error?.code).toBe(-32602)
    } finally {
      await stop()
    }
  })
})
