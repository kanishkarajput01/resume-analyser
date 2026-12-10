export type Tier = 'S' | 'A' | 'B' | 'C' | 'D' | 'F'

/** Letter grade for a 1–10 rating. */
export function tierFor(rating: number): Tier {
  if (rating >= 9) return 'S'
  if (rating >= 8) return 'A'
  if (rating >= 7) return 'B'
  if (rating >= 6) return 'C'
  if (rating >= 4) return 'D'
  return 'F'
}

export const TIER_LABEL: Record<Tier, string> = {
  S: 'Hire on sight',
  A: 'Interview ready',
  B: 'Solid',
  C: 'Needs polish',
  D: 'Needs work',
  F: 'Start over',
}
