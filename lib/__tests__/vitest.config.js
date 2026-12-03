import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['lib/**/__tests__/**/*.test.js', 'app/**/__tests__/**/*.test.js'],
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'json-summary'],
      include: ['lib/**/*.js', 'app/api/**/*.js'],
      exclude: ['**/__tests__/**'],
    },
  },
})
