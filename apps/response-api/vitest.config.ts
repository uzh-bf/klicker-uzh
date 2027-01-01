import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // The assessment session suite runs under node:test.
    exclude: ['test/assessmentSession.test.ts'],
  },
})
