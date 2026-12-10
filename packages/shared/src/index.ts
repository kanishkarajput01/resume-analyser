import * as z from 'zod'

/* ---------- Resume sections ---------- */

export type Section = {
  id: string
  name: string
  text: string
  /** Character offsets into the full resume text, used to jump to the section. */
  start: number
  end: number
}

/* ---------- Section analysis (LLM structured output) ---------- */

export const SectionAnalysisSchema = z.object({
  summary: z.string().describe('2–3 sentence summary of what this section says about the candidate'),
  strengths: z.array(z.string()).describe('Up to 3 specific strengths'),
  improvements: z.array(z.string()).describe('Up to 3 specific, actionable improvements'),
  rating: z.number().int().min(1).max(10).describe('Quality of this section, 1–10'),
})
export type SectionAnalysis = z.infer<typeof SectionAnalysisSchema> & { sectionId: string; sectionName: string }

export const ResumeSummarySchema = z.object({
  headline: z.string().describe('One line describing the candidate, e.g. "Frontend developer, 4 yrs, React/TS"'),
  overview: z.string().describe('A short paragraph summarising the whole resume'),
  topStrengths: z.array(z.string()).describe('Top 3 strengths across sections'),
  topImprovements: z.array(z.string()).describe('Top 3 improvements, most important first'),
  overallRating: z.number().int().min(1).max(10),
})
export type ResumeSummary = z.infer<typeof ResumeSummarySchema>

export type AnalysisResult = {
  sections: Section[]
  analyses: SectionAnalysis[]
  summary: ResumeSummary | null
  errors: string[]
}

export type AnalysisEvent =
  | { type: 'sections'; sections: Section[] }
  | { type: 'sectionDone'; sectionId: string; ok: boolean }
  | { type: 'summaryDone'; ok: boolean }
  | { type: 'result'; result: AnalysisResult }
  | { type: 'error'; message: string }

/* ---------- Upload ---------- */

export type ResumeSession = { sessionId: string; text: string; sections: Section[]; chunks: number }

/* ---------- RAG: Search & Ask ---------- */

export type Passage = {
  chunkId: string
  section: string
  text: string
  start: number
  end: number
  score: number
}

export const GradeSchema = z.object({
  relevant: z.array(z.number().int()).describe('Numbers of the passages that help answer the question'),
})

export const RewriteQuerySchema = z.object({
  query: z.string().describe('A better search query: key terms and synonyms, no filler words'),
})

export const AnswerSchema = z.object({
  found: z.boolean().describe('false if the passages do not answer the question'),
  answer: z.string().describe('Answer using [n] markers that refer to passage numbers'),
  citations: z.array(z.number().int()).describe('Passage numbers used, 1-based'),
})

export type AskStep = 'retrieve' | 'gradeRelevance' | 'rewriteQuery' | 'generate' | 'notFound'

export type AskResult = {
  found: boolean
  answer: string
  /** Passages numbered [1]..[n] as referenced in the answer. */
  sources: Passage[]
  rewrittenQuery: string | null
}

export type AskEvent =
  | { type: 'step'; step: AskStep }
  | { type: 'result'; result: AskResult }
  | { type: 'error'; message: string }

/* ---------- Limits ---------- */

export const MAX_FILE_BYTES = 2 * 1024 * 1024
export const MAX_TEXT_CHARS = 30_000

/* ---------- Sample ---------- */

export const SAMPLE_RESUME = `Priya Sharma
Bengaluru, India | priya.sharma@example.com | +91 98765 43210 | linkedin.com/in/priya-sharma

Summary
Frontend developer with 4 years of experience building fast, accessible React and TypeScript apps for EdTech products.

Experience
Frontend Developer, Acme Learning (Jan 2022 – Present)
- Built a design-system component library in React and TypeScript used by 6 product teams
- Improved page load time by 40% through code-splitting and lazy loading
- Led the migration from JavaScript to TypeScript across 120+ files
- Automated release checks with GitHub Actions, saving about 5 hours a week
- Worked on the analytics dashboard

Software Engineer Intern, Brightpath Tech (Jun 2021 – Dec 2021)
- Developed REST API endpoints in Node.js and Express for the course catalogue
- Wrote unit tests with Jest, raising coverage from 45% to 78%

Projects
Resume Analyser — React, LangGraph, OpenAI
- AI tool that reviews each resume section and answers questions with cited sources
StudySync — React Native, Firebase
- Shared study planner used by 300+ students at my university

Education
B.Sc., Rohilkhand University, 2021

Skills
React, TypeScript, JavaScript, Node.js, GraphQL, Jest, SCSS, Tailwind, GitHub Actions, CI/CD

Certifications
AWS Certified Cloud Practitioner (2023)
`
