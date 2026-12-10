import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { app } from './app.js'
import { config } from './config.js'

// In production (Docker), the API also serves the built web app, so one service runs everything.
const webDist = process.env.WEB_DIST ?? resolve(process.cwd(), '../web/dist')
if (existsSync(webDist)) {
  app.use('/*', serveStatic({ root: webDist }))
  app.get('*', serveStatic({ path: resolve(webDist, 'index.html') }))
}

if (!config.mockLlm && !process.env.OPENAI_API_KEY) {
  console.warn('⚠ OPENAI_API_KEY is not set. Add it to apps/api/.env, or run with MOCK_LLM=true.')
}

serve({ fetch: app.fetch, port: config.port }, ({ port }) => {
  console.log(`API on http://localhost:${port}${config.mockLlm ? '  (mock LLM — no API key used)' : ''}`)
})
