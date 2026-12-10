import { useEffect, useState } from 'react'
import { Search } from 'lucide-react'
import type { Passage } from '@ra/shared'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { searchResume } from '@/lib/api'
import { HighlightTerms } from './HighlightTerms'
import styles from './SearchPanel.module.scss'

const EXAMPLES = ['TypeScript', 'leadership', 'testing', 'performance', 'education']

export function SearchPanel({ sessionId, onJump }: { sessionId: string; onJump: (p: Passage) => void }) {
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<{ q: string; passages: Passage[] } | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    const q = query.trim()
    if (!q) return
    const ctrl = new AbortController()
    const t = setTimeout(() => {
      searchResume(sessionId, q, ctrl.signal)
        .then((passages) => { setFound({ q, passages }); setError('') })
        .catch((e: Error) => { if (e.name !== 'AbortError') setError(e.message) })
    }, 250)
    return () => { clearTimeout(t); ctrl.abort() }
  }, [query, sessionId])

  // Only show results that belong to the current query (avoids stale results while typing/clearing).
  const results = found && found.q === query.trim() ? found.passages : null

  return (
    <div className={styles.panel}>
      <div className={styles.box}>
        <Search className={styles.icon} />
        <Input
          aria-label="Search your resume"
          placeholder="Search by keyword or meaning, e.g. “made the app faster”"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoFocus
        />
      </div>
      <p className={styles.hint}>Hybrid search: exact keywords (BM25) + meaning (embeddings), merged by rank.</p>

      {!query && (
        <div className={styles.examples}>
          Try: {EXAMPLES.map((e) => <button key={e} type="button" onClick={() => setQuery(e)}>{e}</button>)}
        </div>
      )}

      {error && <p role="alert" className={styles.error}>{error}</p>}

      {results && results.length === 0 && <p className={styles.none}>No matches.</p>}

      <ul className={styles.results}>
        {results?.map((p) => (
          <li key={p.chunkId}>
            <button type="button" onClick={() => onJump(p)}>
              <span className={styles.meta}>
                <Badge variant="secondary">{p.section}</Badge>
                <span className={styles.score} title="Relevance">
                  <span style={{ width: `${Math.round(p.score * 100)}%` }} />
                </span>
              </span>
              <span className={styles.text}><HighlightTerms text={p.text} query={query} /></span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
