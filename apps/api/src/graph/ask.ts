import { Annotation, END, START, StateGraph } from '@langchain/langgraph'
import { AnswerSchema, GradeSchema, RewriteQuerySchema, type AskResult, type Passage } from '@ra/shared'
import type { Llm } from '../llm/index.js'
import { hybridSearch, type Session } from '../rag/session.js'

/**
 * Corrective RAG:
 *
 *   START → retrieve → gradeRelevance ─┬─ some relevant ───────────► generate → END
 *              ▲                       ├─ none, first try ─► rewriteQuery ─┐
 *              └───────────────────────┼───────────────────────────────────┘
 *                                      └─ none, second try ─► notFound → END
 *
 * The answer may only use the graded passages, and must cite them as [n].
 */

const MAX_ATTEMPTS = 2

export const AskState = Annotation.Root({
  question: Annotation<string>,
  query: Annotation<string>,
  attempts: Annotation<number>({ reducer: (_, b) => b, default: () => 0 }),
  passages: Annotation<Passage[]>({ reducer: (_, b) => b, default: () => [] }),
  relevant: Annotation<Passage[]>({ reducer: (_, b) => b, default: () => [] }),
  result: Annotation<AskResult | null>({ reducer: (_, b) => b, default: () => null }),
})
type State = typeof AskState.State

const numbered = (ps: Passage[]) => ps.map((p, i) => `[${i + 1}] (${p.section}) ${p.text}`).join('\n\n')

const GRADE_SYSTEM = `You decide which resume passages help answer a question.
Return the numbers of passages that contain information relevant to the question. Return an empty list if none do.`

const REWRITE_SYSTEM = `The search for a question about a resume found nothing relevant.
Rewrite it as a search query: the key terms plus likely synonyms and related resume wording
(e.g. "Where did I study?" → "education university college degree"). No filler words.`

const ANSWER_SYSTEM = `You answer questions about a person's resume using ONLY the numbered passages provided.
- Cite every claim with the passage number in square brackets, e.g. "Led a migration to TypeScript [2]."
- Never use outside knowledge or guess. If the passages do not answer the question, set found=false.
- Be concise: 1–4 sentences. Address the user as "you".`

export function buildAskGraph(llm: Llm, session: Session) {
  const retrieve = async (state: State): Promise<Partial<State>> => ({
    passages: await hybridSearch(session, state.query || state.question, 6),
    attempts: state.attempts + 1,
  })

  const gradeRelevance = async (state: State): Promise<Partial<State>> => {
    if (!state.passages.length) return { relevant: [] }
    const { relevant } = await llm.structured('gradeRelevance', GradeSchema, {
      system: GRADE_SYSTEM,
      user: `Question: ${state.question}\n\nPassages:\n${numbered(state.passages)}`,
      ctx: { question: `${state.question} ${state.query}`, passages: state.passages.map((p) => `${p.section}: ${p.text}`) },
    })
    const keep = new Set(relevant.filter((n) => n >= 1 && n <= state.passages.length))
    return { relevant: state.passages.filter((_, i) => keep.has(i + 1)) }
  }

  const route = (state: State) =>
    state.relevant.length ? 'generate' : state.attempts < MAX_ATTEMPTS ? 'rewriteQuery' : 'notFound'

  const rewriteQuery = async (state: State): Promise<Partial<State>> => {
    const { query } = await llm.structured('rewriteQuery', RewriteQuerySchema, {
      system: REWRITE_SYSTEM,
      user: state.question,
      ctx: { question: state.question },
    })
    return { query }
  }

  const generate = async (state: State): Promise<Partial<State>> => {
    const sources = state.relevant
    const out = await llm.structured('answer', AnswerSchema, {
      system: ANSWER_SYSTEM,
      user: `Question: ${state.question}\n\nPassages:\n${numbered(sources)}`,
      ctx: { question: `${state.question} ${state.query}`, passages: sources.map((p) => `${p.section}: ${p.text}`) },
    })
    const rewrittenQuery = state.attempts > 1 ? state.query : null
    if (!out.found) return { result: notFoundResult(rewrittenQuery) }
    // Drop any [n] that does not point to a real passage.
    const answer = out.answer.replace(/\[(\d+)\]/g, (m, n) => (Number(n) >= 1 && Number(n) <= sources.length ? m : ''))
    return { result: { found: true, answer, sources, rewrittenQuery } }
  }

  const notFound = (state: State): Partial<State> => ({
    result: notFoundResult(state.attempts > 1 ? state.query : null),
  })

  return new StateGraph(AskState)
    .addNode('retrieve', retrieve)
    .addNode('gradeRelevance', gradeRelevance)
    .addNode('rewriteQuery', rewriteQuery)
    .addNode('generate', generate)
    .addNode('notFound', notFound)
    .addEdge(START, 'retrieve')
    .addEdge('retrieve', 'gradeRelevance')
    .addConditionalEdges('gradeRelevance', route, ['generate', 'rewriteQuery', 'notFound'])
    .addEdge('rewriteQuery', 'retrieve')
    .addEdge('generate', END)
    .addEdge('notFound', END)
    .compile()
}

function notFoundResult(rewrittenQuery: string | null): AskResult {
  return {
    found: false,
    answer: "I couldn't find anything about that in your resume, so I won't guess.",
    sources: [],
    rewrittenQuery,
  }
}
