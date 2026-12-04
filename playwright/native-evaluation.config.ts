import { defineConfig } from '@playwright/test'
import base from './playwright.config.js'

// This proof uses an already seeded, marked disposable database. It must never
// run the regular suite's cleanup/seed hook against a retained database.
export default defineConfig({
  ...base,
  globalSetup: undefined,
  testDir: './native-evaluation',
  testMatch: '**/response-example.spec.ts',
  workers: 1,
  timeout: 300_000,
  use: { ...base.use, trace: 'off', video: 'off' },
})
