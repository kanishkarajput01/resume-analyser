export type AnswerPart = { kind: 'text'; text: string } | { kind: 'cite'; n: number }

/** Splits "Did X [1] and Y [2]." into text and citation parts. */
export function splitCitations(answer: string): AnswerPart[] {
  return answer
    .split(/(\[\d+\])/g)
    .filter(Boolean)
    .map((part) => {
      const m = part.match(/^\[(\d+)\]$/)
      return m ? { kind: 'cite', n: Number(m[1]) } : { kind: 'text', text: part }
    })
}
