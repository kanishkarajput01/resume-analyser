import { useRef, useState, type DragEvent } from 'react'
import { FileText, Loader2, Sparkles, Upload } from 'lucide-react'
import { MAX_FILE_BYTES, SAMPLE_RESUME } from '@ra/shared'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import styles from './ResumeInput.module.scss'

export type ResumeInputValue = { file: File } | { text: string }

const ACCEPT = '.pdf,.docx,.txt,.md'

export function ResumeInput({ busy, onSubmit }: { busy: boolean; onSubmit: (v: ResumeInputValue) => void }) {
  const [tab, setTab] = useState<'upload' | 'paste'>('upload')
  const [file, setFile] = useState<File | null>(null)
  const [text, setText] = useState('')
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)

  function pick(f: File | undefined) {
    if (!f) return
    if (f.size > MAX_FILE_BYTES) return setError('That file is larger than 2 MB.')
    if (!/\.(pdf|docx|txt|md)$/i.test(f.name)) return setError('Use a PDF, DOCX, TXT or MD file.')
    setError('')
    setFile(f)
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setDragging(false)
    pick(e.dataTransfer.files[0])
  }

  function loadSample() {
    setText(SAMPLE_RESUME)
    setTab('paste')
  }

  const ready = tab === 'upload' ? !!file : text.trim().length > 0

  return (
    <section className={styles.wrap}>
      <header className={styles.hero}>
        <span className={styles.kicker}>LangGraph · RAG · OpenAI</span>
        <h1>Resume<br />Analyser</h1>
        <p>Get a graded, section-by-section review, then search your resume or ask it questions with cited answers.</p>
        <p className={styles.blink} aria-hidden>Insert resume to start</p>
      </header>

      <Card>
        <CardContent>
          <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
            <TabsList>
              <TabsTrigger value="upload"><Upload /> Upload file</TabsTrigger>
              <TabsTrigger value="paste"><FileText /> Paste text</TabsTrigger>
            </TabsList>

            <TabsContent value="upload">
              <button
                type="button"
                className={styles.dropzone}
                data-dragging={dragging || undefined}
                onClick={() => fileInput.current?.click()}
                onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
                onDragLeave={() => setDragging(false)}
                onDrop={onDrop}
              >
                <Upload className={styles.dropIcon} />
                {file ? (
                  <span><strong>{file.name}</strong> · {(file.size / 1024).toFixed(0)} KB — click to change</span>
                ) : (
                  <span><strong>Drop your resume here</strong> or click to browse<br /><small>PDF, DOCX, TXT or MD · up to 2 MB</small></span>
                )}
              </button>
              <input
                ref={fileInput}
                type="file"
                accept={ACCEPT}
                hidden
                aria-label="Resume file"
                onChange={(e) => pick(e.target.files?.[0])}
              />
            </TabsContent>

            <TabsContent value="paste">
              <Textarea
                aria-label="Resume text"
                placeholder="Paste your resume text here…"
                className={styles.paste}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </TabsContent>
          </Tabs>

          {error && <p className={styles.error} role="alert">{error}</p>}

          <div className={styles.actions}>
            <Button size="lg" disabled={!ready || busy} onClick={() => onSubmit(tab === 'upload' ? { file: file! } : { text })}>
              {busy ? <Loader2 className="animate-spin" /> : <Sparkles />} Analyse resume
            </Button>
            <Button size="lg" variant="outline" onClick={loadSample} disabled={busy}>
              Load sample resume
            </Button>
          </div>
        </CardContent>
      </Card>
    </section>
  )
}
