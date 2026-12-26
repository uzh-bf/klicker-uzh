import { defineConfig, devices } from '@playwright/test'

// End-to-end suite for external MCP clients (see mcp-oauth/README.md). It
// starts its own auth app, lecturer MCP server and mock Edu-ID instead of using
// a devrouter workspace, so the host launcher does not apply. globalSetup
// refuses any database other than the disposable klicker_test.
export default defineConfig({
  testDir: './mcp-oauth',
  testMatch: '**/*.spec.ts',
  globalSetup: './mcp-oauth/globalSetup.ts',
  outputDir: './test-results/mcp-oauth',
  fullyParallel: true,
  workers: process.env.CI ? 2 : undefined,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  timeout: 60_000,
  reporter: [['list']],
  use: {
    ...devices['Desktop Chrome'],
    testIdAttribute: 'data-cy',
    screenshot: 'only-on-failure',
    trace: 'off',
    launchOptions: {
      executablePath: process.env.MCP_OAUTH_E2E_CHROMIUM || undefined,
      // The browser reaches only this machine: authorization codes for the
      // hosted Claude client and the redirect to Manage stay local.
      args: [
        '--no-proxy-server',
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1',
      ],
    },
  },
})
