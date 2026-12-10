import { describe, expect, it } from 'vitest'
import { SAMPLE_RESUME } from '@ra/shared'
import { app } from '../src/app.js'

const upload = (text: string) => {
  const form = new FormData()
  form.set('text', text)
  return app.request('/api/resume', { method: 'POST', body: form })
}

const sseEvents = async (res: Response) =>
  (await res.text()).split('\n').filter((l) => l.startsWith('data:')).map((l) => JSON.parse(l.slice(5)))

describe('API', () => {
  it('indexes pasted text, then searches and streams analysis', async () => {
    const res = await upload(SAMPLE_RESUME)
    expect(res.status).toBe(200)
    const { sessionId, sections } = (await res.json()) as { sessionId: string; sections: unknown[] }
    expect(sections.length).toBe(7)

    const search = await app.request(`/api/search?sessionId=${sessionId}&q=GraphQL`)
    expect(((await search.json()) as { passages: { section: string }[] }).passages[0].section).toBe('Skills')

    const analyze = await app.request('/api/analyze', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId }),
    })
    const events = await sseEvents(analyze)
    expect(events[0].type).toBe('sections')
    expect(events.filter((e) => e.type === 'sectionDone')).toHaveLength(6)
    expect(events.at(-1)).toMatchObject({ type: 'result' })
  })

  it('accepts a .txt upload', async () => {
    const form = new FormData()
    form.set('file', new File([SAMPLE_RESUME], 'resume.txt', { type: 'text/plain' }))
    const res = await app.request('/api/resume', { method: 'POST', body: form })
    expect(res.status).toBe(200)
  })

  it('rejects empty input and unknown file types with a clear 400', async () => {
    expect((await upload('   ')).status).toBe(400)
    const form = new FormData()
    form.set('file', new File(['x'], 'photo.png'))
    const res = await app.request('/api/resume', { method: 'POST', body: form })
    expect(res.status).toBe(400)
    expect(((await res.json()) as { error: string }).error).toMatch(/Unsupported file type/)
  })

  it('returns 404 for an expired or unknown session', async () => {
    expect((await app.request('/api/search?sessionId=nope&q=x')).status).toBe(404)
  })
})
