import { defineConfig } from '@playwright/test'
import {
  assertPlaywrightHostBoundary,
  preserveLocalDatabase,
} from '../util/playwright-host-policy.mjs'

assertPlaywrightHostBoundary()
if (!preserveLocalDatabase()) {
  throw new Error('Use the host launcher with --preserve-database')
}

// No global reset, retries, trace files or videos containing session cookies.
export default defineConfig({
  testDir: './classroom',
  testMatch: 'live.spec.ts',
  timeout: 300_000,
  workers: 1,
  retries: 0,
  reporter: 'list',
  expect: { timeout: 20_000 },
  use: {
    testIdAttribute: 'data-cy',
    ignoreHTTPSErrors: true,
    locale: 'en-US',
    actionTimeout: 20_000,
  },
})
