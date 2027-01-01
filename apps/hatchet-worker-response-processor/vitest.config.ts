import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    // Runtime-mode and processor coverage use node:test, not the Vitest runner.
    exclude: ['test/mode.test.ts', 'test/processor.test.ts'],
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
})
