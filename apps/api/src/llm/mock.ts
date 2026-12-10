import { Embeddings } from '@langchain/core/embeddings'
import type { LlmTask } from './index.js'
import { contentWords, tokenize } from '../lib/text.js'

/**
 * Deterministic stand-in for OpenAI (MOCK_LLM=true). Lets the app, its tests and CI run with no
 * API key. Output is rule-based: plausible, not smart.
 */

const ACTION_VERBS = new Set(
  'led built developed designed implemented improved reduced increased launched created managed optimized delivered automated migrated architected mentored shipped owned scaled'.split(' '),
)

function analyzeSection(name: string, text: string) {
  const lines = text.split('\n').slice(1).map((l) => l.trim()).filter(Boolean)
  const bullets = lines.filter((l) => /^[-•*]/.test(l))
  const withNumbers = bullets.filter((b) => /\d/.test(b)).length
  const verbs = bullets.filter((b) => ACTION_VERBS.has(tokenize(b)[0] ?? '')).length
  const words = contentWords(text).length

  const strengths: string[] = []
  const improvements: string[] = []
  if (withNumbers) strengths.push(`${withNumbers} line${withNumbers > 1 ? 's' : ''} show measurable results.`)
  if (verbs) strengths.push('Bullets lead with strong action verbs.')
  if (words > 25) strengths.push('Gives enough detail to understand the scope of work.')
  if (bullets.length && withNumbers < bullets.length) improvements.push('Add numbers (%, time saved, users) to the bullets that have none.')
  if (bullets.length && verbs < bullets.length) improvements.push('Start every bullet with an action verb such as "Built" or "Led".')
  if (words < 12) improvements.push(`The ${name} section is thin; add more specific detail.`)
  if (!strengths.length) strengths.push('Clear and easy to scan.')

  const rating = Math.max(3, Math.min(10, 4 + strengths.length * 2 - improvements.length))
  const first = lines[0]?.replace(/^[-•*]\s*/, '') ?? ''
  return {
    summary: `The ${name} section has ${lines.length} line${lines.length === 1 ? '' : 's'}${first ? `, starting with "${first.slice(0, 70)}"` : ''}.`,
    strengths: strengths.slice(0, 3),
    improvements: improvements.slice(0, 3),
    rating,
  }
}

type SectionOut = { sectionName: string; strengths: string[]; improvements: string[]; rating: number }

function summarize(analyses: SectionOut[], header: string) {
  const avg = analyses.reduce((s, a) => s + a.rating, 0) / (analyses.length || 1)
  const name = header.split('\n')[0]?.trim() || 'The candidate'
  return {
    headline: `${name} — resume with ${analyses.length} sections`,
    overview: `This resume covers ${analyses.map((a) => a.sectionName).join(', ')}. The strongest section is ${[...analyses].sort((a, b) => b.rating - a.rating)[0]?.sectionName ?? 'n/a'}.`,
    topStrengths: [...new Set(analyses.flatMap((a) => a.strengths))].slice(0, 3),
    topImprovements: [...new Set(analyses.flatMap((a) => a.improvements))].slice(0, 3),
    overallRating: Math.round(avg),
  }
}

/** Words too generic to prove relevance (they match section labels like "Experience:"). */
const GENERIC = new Set(['experience', 'resume', 'cv', 'know', 'knowledge', 'main', 'work', 'worked', 'achieved', 'any'])

function overlap(question: string, passage: string) {
  const q = new Set(contentWords(question).filter((w) => !GENERIC.has(w)))
  return contentWords(passage).filter((w) => q.has(w)).length
}

const SYNONYMS: Record<string, string> = {
  fast: 'performance load time', speed: 'performance', faster: 'performance load time',
  lead: 'led mentored', leadership: 'led mentored', team: 'teams', degree: 'education university b.sc',
  study: 'education university', tests: 'testing jest', languages: 'javascript typescript skills',
  tools: 'skills', job: 'developer engineer', college: 'education university',
  results: 'improved increased reduced saving raising', achievements: 'improved increased reduced saving',
}

function rewriteQuery(question: string) {
  const words = contentWords(question)
  return { query: [...words, ...words.map((w) => SYNONYMS[w] ?? '')].filter(Boolean).join(' ') || question }
}

function grade(question: string, passages: string[]) {
  return { relevant: passages.map((p, i) => (overlap(question, p) > 0 ? i + 1 : 0)).filter(Boolean) }
}

function answer(question: string, passages: string[]) {
  const ranked = passages
    .map((p, i) => ({ n: i + 1, p, o: overlap(question, p) }))
    .filter((x) => x.o > 0)
    .sort((a, b) => b.o - a.o)
    .slice(0, 2)
  if (!ranked.length) return { found: false, answer: 'I could not find this in your resume.', citations: [] }
  const q = new Set(contentWords(question).filter((w) => !GENERIC.has(w)))
  const lineOf = (p: string) =>
    p.split('\n').map((l) => l.replace(/^[-•*]\s*/, '').trim()).find((l) => contentWords(l).some((w) => q.has(w))) ?? p.slice(0, 160)
  return {
    found: true,
    answer: ranked.map((r) => `${lineOf(r.p)} [${r.n}]`).join(' '),
    citations: ranked.map((r) => r.n),
  }
}

export function mockStructured(task: LlmTask, ctx: Record<string, unknown>): unknown {
  const s = (k: string) => String(ctx[k] ?? '')
  switch (task) {
    case 'analyzeSection': return analyzeSection(s('name'), s('text'))
    case 'summarize': return summarize(ctx.analyses as SectionOut[], s('header'))
    case 'gradeRelevance': return grade(s('question'), ctx.passages as string[])
    case 'rewriteQuery': return rewriteQuery(s('question'))
    case 'answer': return answer(s('question'), ctx.passages as string[])
  }
}

/** Local, deterministic embeddings: hashed word + character-trigram counts, L2-normalised. */
export class HashEmbeddings extends Embeddings {
  constructor(private dims = 512) {
    super({})
  }

  private hash(s: string) {
    let h = 2166136261
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
    return Math.abs(h) % this.dims
  }

  private embed(text: string): number[] {
    const v = new Array<number>(this.dims).fill(0)
    for (const w of contentWords(text)) {
      v[this.hash(w)] += 2
      const padded = `#${w}#`
      for (let i = 0; i < padded.length - 2; i++) v[this.hash(padded.slice(i, i + 3))] += 0.5
    }
    const norm = Math.hypot(...v) || 1
    return v.map((x) => x / norm)
  }

  async embedDocuments(texts: string[]) {
    return texts.map((t) => this.embed(t))
  }

  async embedQuery(text: string) {
    return this.embed(text)
  }
}
