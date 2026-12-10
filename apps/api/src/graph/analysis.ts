import { Annotation, END, Send, START, StateGraph } from '@langchain/langgraph'
import {
  ResumeSummarySchema,
  SectionAnalysisSchema,
  type ResumeSummary,
  type Section,
  type SectionAnalysis,
} from '@ra/shared'
import type { Llm } from '../llm/index.js'
import { splitSections } from '../lib/text.js'

/**
 * Map-reduce graph:
 *
 *   START → splitSections ─┬─ Send → analyzeSection (section 1) ─┐
 *                          ├─ Send → analyzeSection (section 2) ─┼─► summarize → END
 *                          └─ Send → analyzeSection (section n) ─┘
 *
 * Each section is analysed in parallel. A failed section is recorded and skipped, so the
 * user still gets a partial result instead of an error page.
 */

const concat = <T>(a: T[], b: T[]) => a.concat(b)

export const AnalysisState = Annotation.Root({
  resume: Annotation<string>,
  sections: Annotation<Section[]>({ reducer: (_, b) => b, default: () => [] }),
  analyses: Annotation<SectionAnalysis[]>({ reducer: concat, default: () => [] }),
  failedSections: Annotation<string[]>({ reducer: concat, default: () => [] }),
  summary: Annotation<ResumeSummary | null>({ reducer: (_, b) => b, default: () => null }),
  errors: Annotation<string[]>({ reducer: concat, default: () => [] }),
})
type State = typeof AnalysisState.State

/** Sections that are only contact details are not worth an LLM call. */
const SKIP = new Set(['Header'])

const SECTION_SYSTEM = `You are an experienced tech recruiter and resume coach.
You review ONE section of a resume at a time.
- Base everything on what the section actually says. Never invent facts.
- Strengths and improvements must be specific to this section's content, not generic advice.
- Improvements must be actionable (what to change and how).
- Rate the section 1–10 for how well it would land with a recruiter.`

const SUMMARY_SYSTEM = `You are an experienced tech recruiter. You are given per-section reviews of one resume.
Write an overall summary: a one-line headline, a short overview, the top 3 strengths and the top 3
improvements (most impactful first), and an overall rating 1–10. Do not invent facts.`

export function buildAnalysisGraph(llm: Llm) {
  const splitNode = (state: State): Partial<State> => ({ sections: splitSections(state.resume) })

  const fanOut = (state: State) => {
    const toAnalyse = state.sections.filter((s) => !SKIP.has(s.name))
    return toAnalyse.length
      ? toAnalyse.map((section) => new Send('analyzeSection', { section, resume: state.resume }))
      : 'summarize'
  }

  const analyzeSection = async ({ section, resume }: { section: Section; resume: string }): Promise<Partial<State>> => {
    try {
      const out = await llm.structured('analyzeSection', SectionAnalysisSchema, {
        system: SECTION_SYSTEM,
        user: `Section name: ${section.name}\n\nSection text:\n"""\n${section.text}\n"""\n\nFull resume, for context only (review only the section above):\n"""\n${resume.slice(0, 6000)}\n"""`,
        ctx: { name: section.name, text: section.text },
      })
      return { analyses: [{ ...out, sectionId: section.id, sectionName: section.name }] }
    } catch (err) {
      return { failedSections: [section.id], errors: [`Could not analyse "${section.name}": ${(err as Error).message}`] }
    }
  }

  const summarize = async (state: State): Promise<Partial<State>> => {
    if (!state.analyses.length) return { summary: null }
    try {
      const order = new Map(state.sections.map((s, i) => [s.id, i]))
      const analyses = [...state.analyses].sort((a, b) => order.get(a.sectionId)! - order.get(b.sectionId)!)
      const header = state.sections.find((s) => s.name === 'Header')?.text ?? ''
      const summary = await llm.structured('summarize', ResumeSummarySchema, {
        system: SUMMARY_SYSTEM,
        user: `Resume header:\n${header || '(none)'}\n\nSection reviews:\n${JSON.stringify(
          analyses.map(({ sectionName, summary, strengths, improvements, rating }) => ({ sectionName, summary, strengths, improvements, rating })),
          null,
          2,
        )}`,
        ctx: { analyses, header },
      })
      return { summary }
    } catch (err) {
      return { errors: [`Could not write the overall summary: ${(err as Error).message}`] }
    }
  }

  return new StateGraph(AnalysisState)
    .addNode('splitSections', splitNode)
    .addNode('analyzeSection', analyzeSection as unknown as (s: State) => Promise<Partial<State>>)
    .addNode('summarize', summarize)
    .addEdge(START, 'splitSections')
    .addConditionalEdges('splitSections', fanOut, ['analyzeSection', 'summarize'])
    .addEdge('analyzeSection', 'summarize')
    .addEdge('summarize', END)
    .compile()
}
