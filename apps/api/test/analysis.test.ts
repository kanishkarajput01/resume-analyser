import { describe, expect, it } from 'vitest'
import { SAMPLE_RESUME } from '@ra/shared'
import { buildAnalysisGraph } from '../src/graph/analysis.js'
import { getLlm, type Llm } from '../src/llm/index.js'

describe('analysis graph (map-reduce)', () => {
  it('analyses every non-header section in parallel, then summarises once', async () => {
    const calls: string[] = []
    const base = getLlm()
    const spy: Llm = { structured: (task, schema, req) => (calls.push(task), base.structured(task, schema, req)) }

    const out = await buildAnalysisGraph(spy).invoke({ resume: SAMPLE_RESUME })

    expect(out.analyses.map((a) => a.sectionName).sort()).toEqual(
      ['Certifications', 'Education', 'Experience', 'Projects', 'Skills', 'Summary'],
    )
    expect(calls.filter((t) => t === 'analyzeSection')).toHaveLength(6)
    expect(calls.filter((t) => t === 'summarize')).toHaveLength(1)
    expect(out.summary?.overallRating).toBeGreaterThan(0)
    expect(out.errors).toEqual([])
  })

  it('returns a partial result when one section fails', async () => {
    const base = getLlm()
    const flaky: Llm = {
      structured: (task, schema, req) =>
        task === 'analyzeSection' && req.ctx.name === 'Skills'
          ? Promise.reject(new Error('rate limited'))
          : base.structured(task, schema, req),
    }
    const out = await buildAnalysisGraph(flaky).invoke({ resume: SAMPLE_RESUME })
    expect(out.analyses).toHaveLength(5)
    expect(out.failedSections).toEqual(['s6'])
    expect(out.errors[0]).toContain('Skills')
    expect(out.summary).not.toBeNull()
  })
})
