import type { AnalysisEvent, AskEvent, Passage, ResumeSession } from '@ra/shared'

export class ApiError extends Error {}

async function errorFrom(res: Response): Promise<ApiError> {
  try {
    const body = (await res.json()) as { error?: string }
    return new ApiError(body.error ?? `Request failed (${res.status})`)
  } catch {
    return new ApiError(`Request failed (${res.status})`)
  }
}

export async function createResumeSession(input: { file: File } | { text: string }): Promise<ResumeSession> {
  const form = new FormData()
  if ('file' in input) form.set('file', input.file)
  else form.set('text', input.text)
  const res = await fetch('/api/resume', { method: 'POST', body: form })
  if (!res.ok) throw await errorFrom(res)
  return res.json()
}

export async function searchResume(sessionId: string, q: string, signal?: AbortSignal): Promise<Passage[]> {
  const params = new URLSearchParams({ sessionId, q })
  const res = await fetch(`/api/search?${params}`, { signal })
  if (!res.ok) throw await errorFrom(res)
  return ((await res.json()) as { passages: Passage[] }).passages
}

/** POSTs JSON and reads the Server-Sent Events response (EventSource only supports GET). */
async function postSse<E>(url: string, body: unknown, onEvent: (e: E) => void, signal?: AbortSignal) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
  if (!res.ok || !res.body) throw await errorFrom(res)

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += value
    const frames = buffer.split('\n\n')
    buffer = frames.pop() ?? ''
    for (const frame of frames) {
      const data = frame
        .split('\n')
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trimStart())
        .join('\n')
      if (data) onEvent(JSON.parse(data) as E)
    }
  }
}

export const streamAnalysis = (sessionId: string, onEvent: (e: AnalysisEvent) => void, signal?: AbortSignal) =>
  postSse<AnalysisEvent>('/api/analyze', { sessionId }, onEvent, signal)

export const streamAsk = (sessionId: string, question: string, onEvent: (e: AskEvent) => void, signal?: AbortSignal) =>
  postSse<AskEvent>('/api/ask', { sessionId, question }, onEvent, signal)
