// Addresses, identities and test clients shared by the setup and the specs.

export const AUTH_PORT = 3010
export const MCP_PORT = 7081
export const MCP_PUBLIC_PORT = 7082
export const EDUID_PORT = 4312
export const BIFROST_PORT = 8090

export const AUTH_ORIGIN = `http://localhost:${AUTH_PORT}`
export const ISSUER = `${AUTH_ORIGIN}/api/oauth`
export const MCP_URL = `http://localhost:${MCP_PUBLIC_PORT}/lecturer`
export const MCP_INTERNAL_URL = `http://localhost:${MCP_PORT}/mcp`
export const EDUID_ISSUER = `http://localhost:${EDUID_PORT}`
export const BIFROST_ORIGIN = `http://localhost:${BIFROST_PORT}`

export const EDUID_CLIENT_ID = 'klicker-mcp-e2e'
export const EXCHANGE_CLIENT_ID = 'mcp-lecturer'
export const BIFROST_CLIENT_ID = 'bifrost-e2e'

export interface RunSecrets {
  app: string
  bifrost: string
  cookies: string
  eduId: string
  exchange: string
  // Private key of the authorization server, as a JSON Web Key.
  signingJwk: string
}

const SECRETS_ENV = 'MCP_OAUTH_E2E_SECRETS'

/** Shares the secrets the global setup generated with the test workers. */
export function shareSecrets(secrets: RunSecrets) {
  process.env[SECRETS_ENV] = JSON.stringify(secrets)
}

export function runSecrets(): RunSecrets {
  const value = process.env[SECRETS_ENV]
  if (!value) throw new Error('The global setup has not run')
  return JSON.parse(value) as RunSecrets
}

export interface Lecturer {
  userId: string
  shortname: string
  password: string
  email: string
  eduIdSub: string
  courseId: string
  courseName: string
}

// Seeded lecturers. The first one comes with an Edu-ID account and courses;
// the global setup links the second one and gives it a course.
export const LECTURER_A: Lecturer = {
  userId: '76047345-3801-4628-ae7b-adbebcfe8821',
  shortname: 'lecturer',
  password: 'abcd',
  email: 'lecturer@df.uzh.ch',
  eduIdSub: '29440fb7-5347-4244-a83a-7ce8379d80e4@eduid.ch',
  courseId: '7c12e44e-d083-4acf-845e-4c34aaff6b49',
  courseName: 'Testkurs',
}
export const LECTURER_B: Lecturer = {
  userId: '76047345-3801-4628-ae7b-adbebcfe8823',
  shortname: 'pro1',
  password: 'abcd',
  email: 'pro1@df.uzh.ch',
  eduIdSub: 'mcp-e2e-lecturer-b@eduid.ch',
  courseId: '5d0f1c0a-3f0e-4c63-9d6b-0c1f3b7a9e21',
  courseName: 'MCP E2E course of lecturer B',
}
export const LECTURERS = [LECTURER_A, LECTURER_B]

export const CLAUDE_CLIENT_ID =
  'https://claude.ai/oauth/mcp-oauth-client-metadata'
export const CLAUDE_CALLBACK = 'https://claude.ai/api/mcp/auth_callback'
export const CLAUDE_CODE_CLIENT_ID =
  'https://claude.ai/oauth/claude-code-client-metadata'
export const UNKNOWN_CLIENT_ID = 'https://unknown-client.example/client.json'
