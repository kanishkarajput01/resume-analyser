import { useRef, useState, type FormEvent } from 'react'
import { Check, CircleSlash, Loader2, MessageSquareText, SendHorizontal } from 'lucide-react'
import type { AskResult, AskStep, Passage } from '@ra/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { streamAsk } from '@/lib/api'
import { splitCitations } from './citations'
import styles from './AskPanel.module.scss'

const SUGGESTIONS = ['What are my main skills?', 'Where did I study?', 'What results have I achieved?', 'Do I have Kubernetes experience?']

const STEP_LABEL: Record<AskStep, string> = {
  retrieve: 'Searching your resume',
  gradeRelevance: 'Checking which passages are relevant',
  rewriteQuery: 'Nothing relevant — rewording the search',
  generate: 'Writing a cited answer',
  notFound: 'Not found',
}

type Turn = { id: number; question: string; steps: AskStep[]; result: AskResult | null; error: string | null }

export function AnswerText({ answer, onCite }: { answer: string; onCite: (n: number) => void }) {
  return (
    <p className={styles.answer}>
      {splitCitations(answer).map((part, i) =>
        part.kind === 'text' ? (
          <span key={i}>{part.text}</span>
        ) : (
          <button key={i} type="button" className={styles.cite} onClick={() => onCite(part.n)} aria-label={`Show source ${part.n}`}>
            {part.n}
          </button>
        ),
      )}
    </p>
  )
}

export function AskPanel({ sessionId, onJump }: { sessionId: string; onJump: (p: Passage) => void }) {
  const [question, setQuestion] = useState('')
  const [turns, setTurns] = useState<Turn[]>([])
  const [busy, setBusy] = useState(false)
  const nextId = useRef(1)

  const update = (id: number, fn: (t: Turn) => Turn) => setTurns((ts) => ts.map((t) => (t.id === id ? fn(t) : t)))

  async function ask(q: string) {
    if (!q.trim() || busy) return
    const id = nextId.current++
    setTurns((ts) => [{ id, question: q.trim(), steps: [], result: null, error: null }, ...ts])
    setQuestion('')
    setBusy(true)
    try {
      await streamAsk(sessionId, q.trim(), (e) => {
        if (e.type === 'step') update(id, (t) => ({ ...t, steps: [...t.steps, e.step] }))
        if (e.type === 'result') update(id, (t) => ({ ...t, result: e.result }))
        if (e.type === 'error') update(id, (t) => ({ ...t, error: e.message }))
      })
    } catch (err) {
      update(id, (t) => ({ ...t, error: (err as Error).message }))
    } finally {
      setBusy(false)
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    void ask(question)
  }

  return (
    <div className={styles.panel}>
      <form onSubmit={submit} className={styles.form}>
        <Input
          aria-label="Ask a question about your resume"
          placeholder="Ask anything about your resume…"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          autoFocus
        />
        <Button type="submit" disabled={busy || !question.trim()}>
          {busy ? <Loader2 className="animate-spin" /> : <SendHorizontal />} Ask
        </Button>
      </form>
      <p className={styles.hint}>Answers use only your resume and cite their sources. If it isn't there, you'll be told.</p>

      {turns.length === 0 && (
        <div className={styles.suggestions}>
          {SUGGESTIONS.map((s) => <button key={s} type="button" onClick={() => void ask(s)}>{s}</button>)}
        </div>
      )}

      {turns.map((t) => (
        <article key={t.id} className={styles.turn} data-found={t.result ? String(t.result.found) : undefined}>
          <h3><MessageSquareText /> {t.question}</h3>

          {!t.result && !t.error && (
            <ol className={styles.steps} aria-label="Progress">
              {t.steps.map((s, i) => <li key={i}><Check /> {STEP_LABEL[s]}</li>)}
              <li><Loader2 className="animate-spin" /> Working…</li>
            </ol>
          )}

          {t.error && <p role="alert" className={styles.error}>{t.error}</p>}

          {t.result && (
            <>
              {t.result.found ? (
                <AnswerText answer={t.result.answer} onCite={(n) => t.result!.sources[n - 1] && onJump(t.result!.sources[n - 1])} />
              ) : (
                <p className={styles.notFound}><CircleSlash /> {t.result.answer}</p>
              )}
              {t.result.rewrittenQuery && (
                <p className={styles.meta}>Also searched for: <em>{t.result.rewrittenQuery}</em></p>
              )}
              {t.result.sources.length > 0 && (
                <ol className={styles.sources}>
                  {t.result.sources.map((p, i) => (
                    <li key={p.chunkId}>
                      <button type="button" onClick={() => onJump(p)}>
                        <span className={styles.num}>{i + 1}</span>
                        <Badge variant="secondary">{p.section}</Badge>
                        <span className={styles.snippet}>{p.text}</span>
                      </button>
                    </li>
                  ))}
                </ol>
              )}
            </>
          )}
        </article>
      ))}
    </div>
  )
}
