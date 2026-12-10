import { Hono, type Context } from 'hono'
import { cors } from 'hono/cors'
import { streamSSE } from 'hono/streaming'
import type { AnalysisEvent, AnalysisResult, AskEvent, ResumeSession, SectionAnalysis } from '@ra/shared'
import { config } from './config.js'
import { getLlm } from './llm/index.js'
import { cleanText, extractText, InputError } from './lib/extract.js'
import { createSession, getSession, hybridSearch } from './rag/session.js'
import { buildAnalysisGraph } from './graph/analysis.js'
import { buildAskGraph } from './graph/ask.js'

export const app = new Hono()

app.use('/api/*', cors({ origin: config.corsOrigin }))

app.onError((err, c) => {
  if (err instanceof InputError) return c.json({ error: err.message }, 400)
  console.error(err)
  return c.json({ error: 'Something went wrong. Please try again.' }, 500)
})

const sessionGone = (c: Context) => c.json({ error: 'This session has expired. Please add your resume again.' }, 404)

app.get('/api/health', (c) => c.json({ ok: true, mock: config.mockLlm }))

/** Upload a file or paste text → split into sections → index for search. */
app.post('/api/resume', async (c) => {
  const body = await c.req.parseBody()
  const file = body.file
  const text =
    file instanceof File ? await extractText(file) : typeof body.text === 'string' ? cleanText(body.text) : null
  if (!text) throw new InputError('Upload a file or paste your resume text.')

  const session = await createSession(text)
  return c.json<ResumeSession>({
    sessionId: session.id,
    text: session.text,
    sections: session.sections,
    chunks: session.chunks.length,
  })
})

/** Run the section-analysis graph, streaming progress as Server-Sent Events. */
app.post('/api/analyze', async (c) => {
  const { sessionId } = await c.req.json<{ sessionId: string }>()
  const session = getSession(sessionId)
  if (!session) return sessionGone(c)

  return streamSSE(c, async (stream) => {
    const send = (e: AnalysisEvent) => stream.writeSSE({ data: JSON.stringify(e) })
    const analyses: SectionAnalysis[] = []
    const errors: string[] = []
    let summary: AnalysisResult['summary'] = null

    try {
      await send({ type: 'sections', sections: session.sections })
      const graph = buildAnalysisGraph(getLlm())
      const updates = await graph.stream({ resume: session.text }, { streamMode: 'updates', maxConcurrency: 4 })

      for await (const chunk of updates) {
        for (const [node, update] of Object.entries(chunk as Record<string, Record<string, unknown>>)) {
          if (!update) continue
          errors.push(...((update.errors as string[]) ?? []))
          if (node === 'analyzeSection') {
            for (const a of (update.analyses as SectionAnalysis[]) ?? []) {
              analyses.push(a)
              await send({ type: 'sectionDone', sectionId: a.sectionId, ok: true })
            }
            for (const id of (update.failedSections as string[]) ?? []) await send({ type: 'sectionDone', sectionId: id, ok: false })
          }
          if (node === 'summarize') {
            summary = (update.summary as AnalysisResult['summary']) ?? null
            await send({ type: 'summaryDone', ok: summary !== null })
          }
        }
      }

      const order = new Map(session.sections.map((s, i) => [s.id, i]))
      analyses.sort((a, b) => order.get(a.sectionId)! - order.get(b.sectionId)!)
      await send({ type: 'result', result: { sections: session.sections, analyses, summary, errors } })
    } catch (err) {
      console.error(err)
      await send({ type: 'error', message: 'The analysis failed. Please try again.' })
    }
  })
})

/** Hybrid (semantic + keyword) search over the resume. */
app.get('/api/search', async (c) => {
  const session = getSession(c.req.query('sessionId'))
  if (!session) return sessionGone(c)
  const q = (c.req.query('q') ?? '').trim()
  if (!q) return c.json({ passages: [] })
  return c.json({ passages: await hybridSearch(session, q, 8) })
})

/** Ask a question; the corrective-RAG graph streams its steps, then the cited answer. */
app.post('/api/ask', async (c) => {
  const { sessionId, question } = await c.req.json<{ sessionId: string; question: string }>()
  const session = getSession(sessionId)
  if (!session) return sessionGone(c)
  if (!question?.trim()) throw new InputError('Type a question first.')

  return streamSSE(c, async (stream) => {
    const send = (e: AskEvent) => stream.writeSSE({ data: JSON.stringify(e) })
    try {
      const graph = buildAskGraph(getLlm(), session)
      const updates = await graph.stream({ question: question.trim(), query: question.trim() }, { streamMode: 'updates' })
      for await (const chunk of updates) {
        for (const [node, update] of Object.entries(chunk as Record<string, { result?: unknown }>)) {
          await send({ type: 'step', step: node as Extract<AskEvent, { type: 'step' }>['step'] })
          if (update?.result) await send({ type: 'result', result: update.result as never })
        }
      }
    } catch (err) {
      console.error(err)
      await send({ type: 'error', message: 'Could not answer that. Please try again.' })
    }
  })
})
