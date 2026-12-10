import { expect, it } from 'vitest'
import { splitCitations } from '@/components/citations'

it('splits an answer into text and citation parts', () => {
  expect(splitCitations('Led a migration [2] and wrote tests [1].')).toEqual([
    { kind: 'text', text: 'Led a migration ' },
    { kind: 'cite', n: 2 },
    { kind: 'text', text: ' and wrote tests ' },
    { kind: 'cite', n: 1 },
    { kind: 'text', text: '.' },
  ])
})
