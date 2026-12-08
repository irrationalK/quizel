import type { AnswerRow } from './backend'

/** Ergebnis einer Antwort für die Anzeige: richtig, teilweise oder falsch */
export type ResultKind = 'correct' | 'partial' | 'wrong'

export function resultKind(correctness: number | null | undefined): ResultKind {
  if (correctness == null || correctness <= 0) return 'wrong'
  return correctness >= 1 ? 'correct' : 'partial'
}

export type TagSummary = { tag: string; correct: number; total: number }

export type PersonalSummary = {
  /** vollständig richtig beantwortete Fragen */
  correct: number
  /** bewertete Fragen (ohne Umfragen/Infofolien) */
  total: number
  byTag: TagSummary[]
}

/** Name für Fragen ohne Tag */
export const UNTAGGED = 'Ohne Thema'

/**
 * Persönliche Zusammenfassung nach Tags (CLAUDE.md 5.2).
 * questionTags[i] = Tags der Frage i, null = nicht bewertet (Umfrage, Infofolie).
 * Bei Neuabstimmung zählt die letzte Runde. Nicht beantwortete Fragen zählen als falsch.
 */
export function buildSummary(
  questionTags: readonly (string[] | null)[],
  answers: readonly AnswerRow[],
): PersonalSummary {
  const latest = new Map<number, AnswerRow>()
  for (const a of answers) {
    const prev = latest.get(a.questionIndex)
    if (!prev || a.round > prev.round) latest.set(a.questionIndex, a)
  }
  const tags = new Map<string, TagSummary>()
  let correct = 0
  let total = 0
  questionTags.forEach((qTags, index) => {
    if (qTags === null) return
    const ok = resultKind(latest.get(index)?.correctness) === 'correct'
    total++
    if (ok) correct++
    for (const tag of qTags.length ? qTags : [UNTAGGED]) {
      const t = tags.get(tag) ?? { tag, correct: 0, total: 0 }
      t.total++
      if (ok) t.correct++
      tags.set(tag, t)
    }
  })
  return { correct, total, byTag: [...tags.values()] }
}
