import { useEffect, useRef } from 'react'
import type { Section } from '@ra/shared'
import styles from './ResumeViewer.module.scss'

export type Highlight = { start: number; end: number; key: number }

/** The resume as plain text. A highlighted range is scrolled into view whenever it changes. */
export function ResumeViewer({
  text,
  sections,
  highlight,
  onJump,
}: {
  text: string
  sections: Section[]
  highlight: Highlight | null
  onJump: (start: number, end: number) => void
}) {
  const markRef = useRef<HTMLElement>(null)

  useEffect(() => {
    markRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [highlight?.key])

  const valid = highlight && highlight.start >= 0 && highlight.end <= text.length && highlight.start < highlight.end

  return (
    <aside className={styles.viewer} aria-label="Your resume">
      <nav className={styles.nav}>
        {sections.map((s) => (
          <button key={s.id} type="button" onClick={() => onJump(s.start, s.end)}>
            {s.name}
          </button>
        ))}
      </nav>
      <div className={styles.paper}>
        {valid ? (
          <>
            {text.slice(0, highlight.start)}
            <mark ref={markRef} key={highlight.key} className={styles.mark} data-testid="highlight">
              {text.slice(highlight.start, highlight.end)}
            </mark>
            {text.slice(highlight.end)}
          </>
        ) : (
          text
        )}
      </div>
    </aside>
  )
}
