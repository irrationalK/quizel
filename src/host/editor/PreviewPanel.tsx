import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Question } from '../../core/quizSchema'
import type { PartialSettings } from '../../core/settings'
import { getLogicFor } from '../../questions/logicRegistry'
import { Segmented } from '../../ui'
import {
  PREVIEW_READY,
  type PreviewPhase,
  type PreviewState,
  type PreviewView,
} from '../preview/protocol'
import styles from './Editor.module.css'
import { parsedQuestion } from './editorState'
import { SAMPLE_PLAYERS } from '../preview/sampleReveal'

const SIZE: Record<PreviewView, { width: number; height: number }> = {
  beamer: { width: 1280, height: 720 },
  phone: { width: 375, height: 812 },
}

function previewUrl(view: PreviewView) {
  return `${import.meta.env.BASE_URL}#/preview?view=${view}`
}

type Props = {
  title: string
  settings: PartialSettings
  question: Question | null
  index: number
  count: number
  errors: readonly string[]
  initialView?: PreviewView
}

/** Live-Vorschau der ausgewählten Frage (CLAUDE.md 7.5) – echte Ansichten im iframe */
export function PreviewPanel({
  title,
  settings,
  question,
  index,
  count,
  errors,
  initialView = 'beamer',
}: Props) {
  const [view, setView] = useState<PreviewView>(initialView)
  const [phase, setPhase] = useState<PreviewPhase>('question')
  const frame = useRef<HTMLIFrameElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [ready, setReady] = useState(0)

  const valid = question ? parsedQuestion(question, index) : null
  const hasAnswer = valid ? getLogicFor(valid).hasAnswer : true
  const state: PreviewState = {
    kind: 'quizel-preview',
    title,
    settings,
    question: valid,
    error: valid ? null : (errors[0] ?? 'Die Frage ist noch unvollständig.'),
    index,
    count,
    phase: view === 'phone' && phase === 'closed' ? 'question' : phase,
  }
  const message = JSON.stringify(state)

  // Stand an die Vorschau schicken – bei jeder Änderung und sobald sie bereit ist
  useEffect(() => {
    frame.current?.contentWindow?.postMessage(JSON.parse(message), window.location.origin)
  }, [message, ready])

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return
      if ((e.data as { kind?: unknown })?.kind === PREVIEW_READY) setReady((n) => n + 1)
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [])

  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setWidth(el.clientWidth)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const size = SIZE[view]
  const maxHeight = view === 'phone' ? 640 : Infinity
  const scale = width > 0 ? Math.min(1, width / size.width, maxHeight / size.height) : 0

  return (
    <section className={styles.preview} aria-label="Vorschau">
      <div className={styles.previewControls}>
        <Segmented
          label="Vorschau"
          compact
          value={view}
          options={[
            { value: 'beamer', label: 'Beamer' },
            { value: 'phone', label: 'Handy' },
          ]}
          onChange={setView}
        />
        {hasAnswer && (
          <Segmented
            label="Moment"
            compact
            value={view === 'phone' && phase === 'closed' ? 'question' : phase}
            options={[
              { value: 'question', label: 'Frage' },
              ...(view === 'beamer' ? [{ value: 'closed' as const, label: 'Verteilung' }] : []),
              { value: 'reveal', label: 'Auflösung' },
            ]}
            onChange={setPhase}
          />
        )}
      </div>
      {view === 'beamer' && hasAnswer && phase !== 'question' && (
        <p className={styles.previewNote}>mit {SAMPLE_PLAYERS} Beispiel-Antworten</p>
      )}
      <div ref={box} className={styles.previewBox}>
        <div
          className={styles.previewFrame}
          style={{ width: size.width * scale, height: size.height * scale }}
        >
          <iframe
            key={view}
            ref={frame}
            title={view === 'beamer' ? 'Vorschau Beamer' : 'Vorschau Handy'}
            src={previewUrl(view)}
            width={size.width}
            height={size.height}
            style={{ transform: `scale(${scale})` }}
          />
        </div>
      </div>
      {view === 'phone' && (
        <p className={styles.muted}>Du kannst die Frage hier selbst beantworten.</p>
      )}
    </section>
  )
}
