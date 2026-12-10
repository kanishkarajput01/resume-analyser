import { describe, expect, it } from 'vitest'
import { SAMPLE_RESUME } from '@ra/shared'
import { createSession, hybridSearch } from '../src/rag/session.js'
import { Bm25 } from '../src/rag/bm25.js'
import { buildAskGraph } from '../src/graph/ask.js'
import { getLlm, type Llm } from '../src/llm/index.js'

describe('BM25', () => {
  it('ranks exact keyword matches first', () => {
    const bm = new Bm25([{ id: 'a', text: 'React and GraphQL' }, { id: 'b', text: 'Python and Django' }])
    expect(bm.search('graphql', 2)).toEqual([{ id: 'a', score: expect.any(Number) }])
  })
})

describe('hybrid search', () => {
  it('returns passages whose offsets point at the exact resume text', async () => {
    const session = await createSession(SAMPLE_RESUME)
    const [top] = await hybridSearch(session, 'TypeScript migration')
    expect(top.section).toBe('Experience')
    expect(SAMPLE_RESUME.slice(top.start, top.end)).toBe(top.text)
  })

  // Small retrieval eval: the right section must be in the top 3 ("hit@3").
  it.each([
    ['GraphQL', 'Skills'],
    ['AWS certification', 'Certifications'],
    ['university degree', 'Education'],
    ['unit tests coverage', 'Experience'],
    ['React Native Firebase app', 'Projects'],
  ])('hit@3: "%s" → %s', async (query, section) => {
    const session = await createSession(SAMPLE_RESUME)
    const hits = await hybridSearch(session, query, 3)
    expect(hits.map((h) => h.section)).toContain(section)
  })
})

describe('ask graph (corrective RAG)', () => {
  it('answers with citations that map to real sources', async () => {
    const session = await createSession(SAMPLE_RESUME)
    const out = await buildAskGraph(getLlm(), session).invoke({ question: 'Which unit tests did I write?', query: 'Which unit tests did I write?' })
    expect(out.result?.found).toBe(true)
    const cited = [...out.result!.answer.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]))
    expect(cited.length).toBeGreaterThan(0)
    for (const n of cited) expect(out.result!.sources[n - 1]).toBeDefined()
  })

  it('rewrites the query once, then says not found instead of guessing', async () => {
    const session = await createSession(SAMPLE_RESUME)
    const out = await buildAskGraph(getLlm(), session).invoke({ question: 'Do I know Kubernetes?', query: 'Do I know Kubernetes?' })
    expect(out.attempts).toBe(2)
    expect(out.result).toMatchObject({ found: false, sources: [] })
  })

  it('removes citation markers that point to passages that do not exist', async () => {
    const session = await createSession(SAMPLE_RESUME)
    const base = getLlm()
    const llm: Llm = {
      structured: (task, schema, req) =>
        task === 'answer'
          ? Promise.resolve(schema.parse({ found: true, answer: 'Built a library [1] and more [9].', citations: [1, 9] }))
          : base.structured(task, schema, req),
    }
    const out = await buildAskGraph(llm, session).invoke({ question: 'component library', query: 'component library' })
    expect(out.result?.answer).toBe('Built a library [1] and more .')
  })
})
