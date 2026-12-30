import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // The runtime mode and processor contracts use node:test.
    exclude: ['test/mode.test.ts', 'test/processor.test.ts'],
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
})
