import { defineConfig } from 'vitest/config'

// Unit tests for pure logic (the engine, scoring, the Worker). Run with `npm test`.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'shared/**/*.test.ts', 'worker/**/*.test.ts', 'engine/**/*.test.ts'],
  },
})
