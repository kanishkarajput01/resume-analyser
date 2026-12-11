import { useEffect, useState, type ReactNode } from 'react'
import { Check, CircleDashed, Loader2, Minus, X } from 'lucide-react'
import type { AnalysisResult, Section } from '@ra/shared'
import { Button } from '@/components/ui/button'
import { TIER_LABEL, tierFor } from '@/lib/grade'
import { Grade } from './Grade'
import styles from './AnalysisPanel.module.scss'

export type SectionStatus = 'pending' | 'done' | 'failed' | 'skipped'

export type AnalysisState = {
  running: boolean
  status: Record<string, SectionStatus>
  summary: 'pending' | 'done' | 'failed'
  result: AnalysisResult | null
  error: string | null
}

const ICON = {
  pending: <Loader2 className="animate-spin" />,
  done: <Check />,
  failed: <X />,
  skipped: <Minus />,
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Counts up from 0 to `target` once, arcade-scoreboard style. */
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

function useCountUp(target: number, ms = 900) {
  const [value, setValue] = useState(() => (reducedMotion() ? target : 0))
  useEffect(() => {
    if (reducedMotion()) return
    let raf = 0
    const t0 = performance.now()
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / ms)
      setValue(Math.round(target * (1 - (1 - p) ** 3)))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return value
}

function SectionLabel({ n, children }: { n: number; children: ReactNode }) {
  return <h2 className={styles.label}>{pad(n)} · {children}</h2>
}

function Scoreboard({ rating }: { rating: number }) {
  const score = useCountUp(rating * 10)
  const tier = tierFor(rating)
  return (
    <div className={styles.scoreboard}>
      <Grade rating ={rating} size="lg" />
      <div>
        <p className={styles.score} aria-label={`Overall score ${rating * 10} out of 100`}>
          {score}<small>/100</small>
        </p>
        <p className={styles.tierLabel}>{TIER_LABEL[tier]}</p>
      </div>
    </div>
  )
}

export function AnalysisPanel({
  sections,
  state,
  onJump,
  onRetry,
}: {
  sections: Section[]
  state: AnalysisState
  onJump: (s: Section) => void
  onRetry: () => void
}) {
  const { result, status } = state
  const analysed = sections.filter((s) => status[s.id] !== 'skipped')
  const doneCount/ = analysed.filter((s) => status[s.id] === 'done' || status[s.id] === 'failed').length

  if (state.error) {
    return (
      <div className={styles.empty}>
        <p className={styles.gameOver}>Game over</p>
        <p>{state.error}</p>
        <Button variant="outline" onClick={onRetry}>Try again</Button>
      </div>
    )
  }

  const breakdownNo = result?.summary ? 3 : 1
  return (
    <div className={styles.panel}>
      {state.running && (
        <ol className={styles.progress} aria-label="Analysis progress">
          <li className={styles.progressHead}>
            Analysing {doneCount}/{analysed.length} sections in parallel…
          </li>
          {sections.map((s) => (
            <li key={s.id} data-status={status[s.id] ?? 'pending'}>
              {ICON[status[s.id] ?? 'pending']} {s.name}
              {status[s.id] === 'skipped' && <small>contact details, not reviewed</small>}
            </li>
          ))}
          <li data-status={state.summary === 'pending' ? (doneCount === analysed.length ? 'pending' : 'waiting') : state.summary}>
            {state.summary === 'pending' && doneCount < analysed.length ? <CircleDashed /> : ICON[state.summary]} Overall summary
          </li>
        </ol>
      )}

      {result?.summary && (
        <section>
          <SectionLabel n={1}>Overall</SectionLabel>
          <article className={styles.summary}>
            <Scoreboard rating={result.summary.overallRating} />
            <h3 className={styles.headline}>{result.summary.headline}</h3>
            <p>{result.summary.overview}</p>
          </article>
        </section>
      )}

      {result?.summary && (
        <section>
          <SectionLabel n={2}>Power-ups &amp; boss fights</SectionLabel>
          <div className={styles.columns}>
            <div className={styles.listCard} data-kind="good">
              <h3>Top strengths</h3>
              <ul className={styles.good}>{result.summary.topStrengths.map((s) => <li key={s}>{s}</li>)}</ul>
            </div>
            <div className={styles.listCard} data-kind="fix">
              <h3>Top improvements</h3>
              <ul className={styles.fix}>{result.summary.topImprovements.map((s) => <li key={s}>{s}</li>)}</ul>
            </div>
          </div>
        </section>
      )}

      {result && result.errors.length > 0 && (
        <div className={styles.partial} role="status">
          Partial result — {result.errors.length} step{result.errors.length > 1 ? 's' : ''} failed:
          <ul>{result.errors.map((e) => <li key={e}>{e}</li>)}</ul>
        </div>
      )}

      {result && result.analyses.length > 0 && (
        <section>
          <SectionLabel n={breakdownNo}>Section breakdown</SectionLabel>
          <div className={styles.breakdown}>
            {result.analyses.map((a) => {
              const section = sections.find((s) => s.id === a.sectionId)!
              return (
                <article key={a.sectionId} className={styles.section}>
                  <header>
                    <h3>{a.sectionName}</h3>
                    <span className={styles.rating}>{a.rating * 10}</span>
                    <Grade rating={a.rating} size="sm" />
                  </header>
                  <div className={styles.bar} aria-hidden><span style={{ width: `${a.rating * 10}%` }} /></div>
                  <p>{a.summary}</p>
                  {a.strengths.length > 0 && <ul className={styles.good}>{a.strengths.map((s) => <li key={s}>{s}</li>)}</ul>}
                  {a.improvements.length > 0 && <ul className={styles.fix}>{a.improvements.map((s) => <li key={s}>{s}</li>)}</ul>}
                  <button type="button" className={styles.jump} onClick={() => onJump(section)}>
                    Show in resume →
                  </button>
                </article>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}
