import { useCallback, useRef, useState } from 'react'
import { toast } from 'sonner'
import { FileSearch, MessageCircleQuestion, RotateCcw, ScanText } from 'lucide-react'
import type { Passage, ResumeSession, Section } from '@ra/shared'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ResumeInput, type ResumeInputValue } from '@/components/ResumeInput'
import { ResumeViewer, type Highlight } from '@/components/ResumeViewer'
import { AnalysisPanel, type AnalysisState } from '@/components/AnalysisPanel'
import { SearchPanel } from '@/components/SearchPanel'
import { AskPanel } from '@/components/AskPanel'
import { createResumeSession, streamAnalysis } from '@/lib/api'
import styles from './App.module.scss'

const SKIPPED = new Set(['Header'])

const initialAnalysis = (sections: Section[]): AnalysisState => ({
  running: true,
  status: Object.fromEntries(sections.map((s) => [s.id, SKIPPED.has(s.name) ? 'skipped' : 'pending'])),
  summary: 'pending',
  result: null,
  error: null,
})

export default function App() {
  const [session, setSession] = useState<ResumeSession | null>(null)
  const [uploading, setUploading] = useState(false)
  const [analysis, setAnalysis] = useState<AnalysisState | null>(null)
  const [highlight, setHighlight] = useState<Highlight | null>(null)
  const jumpKey = useRef(0)

  const jump = useCallback((start: number, end: number) => setHighlight({ start, end, key: ++jumpKey.current }), [])
  const jumpToPassage = useCallback((p: Passage) => jump(p.start, p.end), [jump])

  const runAnalysis = useCallback(async (s: ResumeSession) => {
    setAnalysis(initialAnalysis(s.sections))
    const patch = (fn: (a: AnalysisState) => AnalysisState) => setAnalysis((a) => (a ? fn(a) : a))
    try {
      await streamAnalysis(s.sessionId, (e) => {
        if (e.type === 'sectionDone') patch((a) => ({ ...a, status: { ...a.status, [e.sectionId]: e.ok ? 'done' : 'failed' } }))
        if (e.type === 'summaryDone') patch((a) => ({ ...a, summary: e.ok ? 'done' : 'failed' }))
        if (e.type === 'result') patch((a) => ({ ...a, running: false, result: e.result }))
        if (e.type === 'error') patch((a) => ({ ...a, running: false, error: e.message }))
      })
    } catch (err) {
      patch((a) => ({ ...a, running: false, error: (err as Error).message }))
    }
  }, [])

  async function handleSubmit(input: ResumeInputValue) {
    setUploading(true)
    try {
      const s = await createResumeSession(input)
      setSession(s)
      setHighlight(null)
      window.scrollTo(0, 0)
      void runAnalysis(s)
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setUploading(false)
    }
  }

  function reset() {
    setSession(null)
    setAnalysis(null)
    setHighlight(null)
  }

  if (!session) return <ResumeInput busy={uploading} onSubmit={handleSubmit} />

  return (
    <div className={styles.app}>
      <header className={styles.topbar}>
        <button type="button" className={styles.brand} onClick={reset} aria-label="New resume">
          ← Resume Analyser
        </button>
        <span className={styles.meta}>{session.sections.length} sections · {session.chunks} passages indexed</span>
        <Button variant="outline" size="sm" onClick={reset}><RotateCcw /> New resume</Button>
      </header>

      <main className={styles.workspace}>
        <ResumeViewer text={session.text} sections={session.sections} highlight={highlight} onJump={jump} />

        <Tabs defaultValue="analysis" className={styles.tabs}>
          <TabsList className={styles.tabList}>
            <TabsTrigger value="analysis"><ScanText /> Analysis</TabsTrigger>
            <TabsTrigger value="search"><FileSearch /> Search</TabsTrigger>
            <TabsTrigger value="ask"><MessageCircleQuestion /> Ask</TabsTrigger>
          </TabsList>
          <TabsContent value="analysis" forceMount className={styles.tabContent}>
            {analysis && (
              <AnalysisPanel
                sections={session.sections}
                state={analysis}
                onJump={(s) => jump(s.start, s.end)}
                onRetry={() => void runAnalysis(session)}
              />
            )}
          </TabsContent>
          <TabsContent value="search" className={styles.tabContent}>
            <SearchPanel sessionId={session.sessionId} onJump={jumpToPassage} />
          </TabsContent>
          <TabsContent value="ask" forceMount className={styles.tabContent}>
            <AskPanel sessionId={session.sessionId} onJump={jumpToPassage} />
          </TabsContent>
        </Tabs>
      </main>
    </div>
  )
}
