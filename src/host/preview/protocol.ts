/** Nachrichten zwischen Editor und Vorschau-iframe (#/preview), nur gleiche Herkunft. */
import type { Question } from '../../core/quizSchema'
import type { PartialSettings } from '../../core/settings'

export type PreviewView = 'beamer' | 'phone'
export type PreviewPhase = 'question' | 'closed' | 'reveal'

export type PreviewState = {
  kind: 'quizel-preview'
  title: string
  settings: PartialSettings
  /** gültige Frage – oder null, wenn sie noch Fehler hat */
  question: Question | null
  /** erste Fehlermeldung, falls question null ist */
  error: string | null
  index: number
  count: number
  phase: PreviewPhase
}

export const PREVIEW_READY = 'quizel-preview-ready'

export function isPreviewState(data: unknown): data is PreviewState {
  return (
    typeof data === 'object' &&
    data !== null &&
    (data as { kind?: unknown }).kind === 'quizel-preview'
  )
}
