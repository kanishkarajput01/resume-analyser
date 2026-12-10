import { defineConfig } from 'tsup'

// Bundle the shared workspace package into the server build; keep real npm deps external.
export default defineConfig({
  entry: ['src/server.ts'],
  format: 'esm',
  target: 'node22',
  platform: 'node',
  noExternal: ['@ra/shared'],
  clean: true,
})
