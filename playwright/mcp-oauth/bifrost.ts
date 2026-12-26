// Runs an open-source Bifrost gateway in front of the lecturer MCP server, the
// way an operator would set it up, with one virtual key per lecturer.

import { spawn } from 'node:child_process'
import {
  closeSync,
  mkdtempSync,
  openSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import {
  BIFROST_CLIENT_ID,
  BIFROST_ORIGIN,
  BIFROST_PORT,
  ISSUER,
  MCP_URL,
  runSecrets,
} from './environment.js'

const SERVER_NAME = 'klicker'

interface ToolResult {
  content: { text: string }[]
  isError?: boolean
}

async function request<T>(
  path: string,
  body?: unknown,
  headers: Record<string, string> = {}
): Promise<T> {
  const response = await fetch(`${BIFROST_ORIGIN}${path}`, {
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { 'content-type': 'application/json', ...headers },
    method: body === undefined ? 'GET' : 'POST',
  })
  const text = await response.text()
  if (!response.ok) {
    throw new Error(`Bifrost ${path}: ${response.status} ${text}`)
  }
  return JSON.parse(text) as T
}

/** Starts Bifrost with an empty configuration of its own. */
export async function startBifrost(binary: string) {
  const directory = mkdtempSync(join(tmpdir(), 'klicker-bifrost-'))
  const database = join(directory, 'config.db')
  // Bifrost does not start without its model catalog, which it would download.
  const catalog = createServer((_request, response) => response.end('{}'))
  await new Promise<void>((resolve) =>
    catalog.listen(0, 'localhost', () => resolve())
  )
  const catalogUrl = `http://localhost:${(catalog.address() as AddressInfo).port}/`
  writeFileSync(
    join(directory, 'config.json'),
    JSON.stringify({
      config_store: {
        enabled: true,
        type: 'sqlite',
        config: { path: database },
      },
      framework: {
        pricing: {
          mcp_library_url: catalogUrl,
          model_parameters_url: catalogUrl,
          pricing_url: catalogUrl,
        },
      },
      logs_store: { enabled: false },
    })
  )

  const logDirectory = fileURLToPath(
    new URL('../test-results/mcp-oauth-logs/', import.meta.url)
  )
  const log = openSync(resolve(logDirectory, 'bifrost.log'), 'w')
  const child = spawn(
    binary,
    ['-app-dir', directory, '-host', 'localhost', '-port', `${BIFROST_PORT}`],
    { env: {}, stdio: ['ignore', log, log] }
  )
  closeSync(log)
  let failure: Error | undefined
  child.once('error', (error) => {
    failure = error
  })

  const stop = async () => {
    if (child.pid && child.exitCode === null && child.signalCode === null) {
      await new Promise<void>((resolve) => {
        child.once('exit', () => resolve())
        child.kill('SIGTERM')
      })
    }
    catalog.closeAllConnections()
    await new Promise((resolve) => catalog.close(resolve))
    rmSync(directory, { force: true, recursive: true })
  }

  const deadline = Date.now() + 30_000
  while (!(await fetch(`${BIFROST_ORIGIN}/health`).catch(() => null))?.ok) {
    if (failure || child.exitCode !== null || Date.now() > deadline) {
      await stop()
      throw failure ?? new Error('Bifrost did not start, see bifrost.log')
    }
    await new Promise((resolve) => setTimeout(resolve, 200))
  }

  return {
    stop,

    /**
     * Adds the lecturer MCP server. Bifrost asks the operator to sign in once
     * to find the tools, and says it does not keep that access.
     */
    async addKlicker(authorize: (url: URL) => Promise<unknown>) {
      const added = await request<{
        authorize_url: string
        oauth_config_id: string
      }>('/api/mcp/client', {
        auth_type: 'per_user_oauth',
        connection_string: MCP_URL,
        connection_type: 'http',
        name: SERVER_NAME,
        oauth_config: {
          authorize_url: `${ISSUER}/auth`,
          client_id: BIFROST_CLIENT_ID,
          client_secret: runSecrets().bifrost,
          scopes: ['manage:read', 'offline_access'],
          token_url: `${ISSUER}/token`,
        },
        tools_to_execute: ['*'],
      })
      await authorize(new URL(added.authorize_url))
      await request(
        `/api/mcp/client/${added.oauth_config_id}/complete-oauth`,
        {}
      )
    },

    async createKey(name: string) {
      const { virtual_key } = await request<{ virtual_key: { value: string } }>(
        '/api/governance/virtual-keys',
        {
          mcp_configs: [
            { mcp_client_name: SERVER_NAME, tools_to_execute: ['*'] },
          ],
          name,
        }
      )
      return virtual_key.value
    },

    async callTool(key: string, tool: string, args = {}) {
      const { result } = await request<{ result: ToolResult }>(
        '/mcp',
        {
          id: 1,
          jsonrpc: '2.0',
          method: 'tools/call',
          params: { arguments: args, name: `${SERVER_NAME}-${tool}` },
        },
        { 'x-bf-vk': key }
      )
      return { failed: result.isError === true, text: result.content[0].text }
    },

    /** The authorization request behind the sign-in link in a tool's answer. */
    async authorizationUrl(answer: string) {
      const flow = answer.match(/[?&]flow=([\w-]+)/)?.[1]
      if (!flow) throw new Error(`No sign-in link in: ${answer}`)
      const { authorize_url } = await request<{ authorize_url: string }>(
        `/api/oauth/per-user/flows/${flow}/start`
      )
      return new URL(authorize_url)
    },

    /** Makes Bifrost treat the access tokens it holds as expired. */
    expireAccessTokens() {
      const store = new DatabaseSync(database, { timeout: 5_000 })
      try {
        store
          .prepare('UPDATE oauth_user_tokens SET expires_at = ?')
          .run('2020-01-01 00:00:00+00:00')
      } finally {
        store.close()
      }
    },
  }
}
