import type { Section } from '@ra/shared'

export const STOPWORDS = new Set(
  ('a an the and or but of to in on at by for with from as is are was were be been it its this that these ' +
    'those i me my we our you your he she they them their what which who whom how why when where do does ' +
    'did has have had can could will would should may might about into over than then so if not no any all ' +
    'tell show give find list please there here')
    .split(' '),
)

/** Lower-cased word tokens; keeps tech terms like node.js, c++, c#, ci/cd whole. */
export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9][a-z0-9+#./]*/g) ?? []).map((w) => w.replace(/[./]+$/, ''))
}

export const contentWords = (text: string) => tokenize(text).filter((w) => w.length > 1 && !STOPWORDS.has(w))

const KNOWN_HEADING =
  /^(professional\s+|career\s+|technical\s+|work\s+|key\s+|core\s+|personal\s+|side\s+)?(summary|profile|objective|about( me)?|experience|employment( history)?|work history|education|academics|qualifications|skills|competencies|projects|certifications?|courses|achievements|awards|publications|languages|interests|hobbies|volunteering|volunteer experience|leadership|extracurricular activities)$/i

function isHeading(line: string): boolean {
  const t = line.trim().replace(/[:\s]+$/, '')
  if (!t || t.length > 40) return false
  if (KNOWN_HEADING.test(t)) return true
  // ALL-CAPS line of 1–4 words, e.g. "TECHNICAL SKILLS"
  return /^[A-Z][A-Z &/-]{2,}$/.test(t) && t.split(/\s+/).length <= 4
}

const titleCase = (s: string) =>
  s.toLowerCase().replace(/[:\s]+$/, '').replace(/\b\w/g, (c) => c.toUpperCase())

/**
 * Splits a resume into sections by detecting heading lines. Deterministic (no LLM), and keeps
 * character offsets so the UI can jump to any section or passage.
 * Text before the first heading becomes "Header" (name and contact details).
 */
export function splitSections(text: string): Section[] {
  const lines: { text: string; start: number }[] = []
  let pos = 0
  for (const line of text.split('\n')) {
    lines.push({ text: line, start: pos })
    pos += line.length + 1
  }

  const headings = lines.filter((l) => isHeading(l.text))
  if (headings.length === 0) {
    return [{ id: 's1', name: 'Resume', text: text.trim(), start: 0, end: text.length }]
  }

  const raw: { name: string; start: number; end: number }[] = []
  if (text.slice(0, headings[0].start).trim()) raw.push({ name: 'Header', start: 0, end: headings[0].start })
  headings.forEach((h, i) => {
    raw.push({ name: titleCase(h.text.trim()), start: h.start, end: headings[i + 1]?.start ?? text.length })
  })

  return raw
    .map((s) => ({ ...s, text: text.slice(s.start, s.end).trim() }))
    .filter((s) => s.text.length > 0)
    .map((s, i) => ({ id: `s${i + 1}`, ...s }))
}
