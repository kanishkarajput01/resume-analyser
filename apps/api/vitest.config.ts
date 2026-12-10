import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { env: { MOCK_LLM: 'true' }, testTimeout: 20_000 },
})
