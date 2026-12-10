import { describe, expect, it } from 'vitest'
import { SAMPLE_RESUME } from '@ra/shared'
import { splitSections, tokenize } from '../src/lib/text.js'

describe('splitSections', () => {
  it('finds the sample resume sections with exact offsets', () => {
    const sections = splitSections(SAMPLE_RESUME)
    expect(sections.map((s) => s.name)).toEqual([
      'Header', 'Summary', 'Experience', 'Projects', 'Education', 'Skills', 'Certifications',
    ])
    for (const s of sections) expect(SAMPLE_RESUME.slice(s.start, s.end).trim()).toBe(s.text)
  })

  it('detects ALL-CAPS headings', () => {
    const names = splitSections('Jane\nWORK HISTORY\n- did things\nTECHNICAL SKILLS\nGo, Rust').map((s) => s.name)
    expect(names).toEqual(['Header', 'Work History', 'Technical Skills'])
  })

  it('falls back to one section when there are no headings', () => {
    expect(splitSections('Just some text\nwith no headings')).toHaveLength(1)
  })
})

describe('tokenize', () => {
  it('keeps tech terms whole', () => {
    expect(tokenize('Node.js, C++ and CI/CD.')).toEqual(['node.js', 'c++', 'and', 'ci/cd'])
  })
})
