import { needsAnswer } from '../../core/kruemel'
import type { PublicQuestion, RevealInfo } from '../../core/types'
import { getModule } from '../../questions/registry'
import type { MyAttempt } from '../backend'

export const isClosed = (attempts: MyAttempt[], i: number) =>
  attempts.some((a) => a.questionIndex === i && a.closed)

/** Erste noch offene Frage (davor liegende Infofolien werden mit angezeigt); -1 = alles fertig */
export function startIndex(questions: PublicQuestion[], attempts: MyAttempt[]): number {
  let j = questions.findIndex((q, i) => needsAnswer(q.type) && !isClosed(attempts, i))
  if (j < 0) return -1
  const lastDone = Math.max(-1, ...attempts.filter((a) => a.closed).map((a) => a.questionIndex))
  while (j > 0 && !needsAnswer(questions[j - 1].type) && j - 1 > lastDone) j--
  return j
}

/** Auflösung für die RevealView des Aufgabentyps (Verteilung = eigene Antwort) */
export function revealInfo(q: PublicQuestion, attempt: MyAttempt): RevealInfo | null {
  if (!attempt.reveal) return null
  const mod = getModule(q.type)
  const parsed = mod?.answerSchema.safeParse(attempt.payload)
  const keys = mod && parsed?.success ? mod.distributionKeys(parsed.data, q.data) : []
  return {
    index: q.index,
    solution: attempt.reveal.solution,
    distribution: { counts: Object.fromEntries(keys.map((k) => [k, 1])), total: 1 },
    correctShare: attempt.correctness === null ? null : 1,
    ...(attempt.reveal.explanation ? { explanation: attempt.reveal.explanation } : {}),
  }
}

export type QuestionMark = { symbol: string; text: string; className: MarkClass }
export type MarkClass = 'correct' | 'partial' | 'wrong' | 'open' | 'info'

/** Stand je Frage für die Übersicht „Alle Fragen“ (bester Versuch zählt) */
export function questionMarks(questions: PublicQuestion[], attempts: MyAttempt[]): QuestionMark[] {
  return questions.map((q, i) => {
    if (!needsAnswer(q.type)) return { symbol: 'i', text: 'Info', className: 'info' }
    const own = attempts.filter((a) => a.questionIndex === i)
    if (own.length === 0) return { symbol: '–', text: 'nicht bearbeitet', className: 'open' }
    if (q.type === 'poll') return { symbol: '✓', text: 'abgegeben', className: 'info' }
    const best = Math.max(...own.map((a) => a.correctness ?? 0))
    const closed = own.some((a) => a.closed)
    if (best >= 1) return { symbol: '✓', text: 'richtig', className: 'correct' }
    if (!closed) return { symbol: '…', text: 'noch ein Versuch', className: 'open' }
    if (best > 0) return { symbol: '½', text: 'teilweise richtig', className: 'partial' }
    return { symbol: '✗', text: 'falsch', className: 'wrong' }
  })
}
