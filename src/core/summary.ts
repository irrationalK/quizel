import type { AnswerRow } from './backend'

/** Ergebnis einer Antwort für die Anzeige: richtig, teilweise oder falsch */
export type ResultKind = 'correct' | 'partial' | 'wrong'

export function resultKind(correctness: number | null | undefined): ResultKind {
  if (correctness == null || correctness <= 0) return 'wrong'
  return correctness >= 1 ? 'correct' : 'partial'
}

/** Antwort abgegeben, aber das Ergebnis ist auf dem Gerät noch nicht angekommen */
export function resultPending(
  answers: readonly ({ correctness?: number | null } | null | undefined)[],
): boolean {
  return answers.some((a) => a && a.correctness == null)
}

export type TagSummary = { tag: string; correct: number; total: number }

export type PersonalSummary = {
  /** vollständig richtig beantwortete Fragen */
  correct: number
  /** bewertete Fragen (ohne Umfragen/Infofolien) */
  total: number
  byTag: TagSummary[]
  /** Teamrunde: Fragen (Index), die in Runde 1 nicht und in Runde 2 vollständig richtig waren */
  improved: number[]
  /** Sicherheitsabfrage: Fragen (Index), die falsch beantwortet und als „sicher“ angegeben wurden */
  sureWrong: number[]
}

/** Sicherheitsabfrage: 1 = sicher, 2 = unsicher, 3 = geraten */
export const CONFIDENCE_LABELS: Record<number, string> = {
  1: 'sicher',
  2: 'unsicher',
  3: 'geraten',
}

/** Falsch (nicht vollständig richtig) und „sicher“ – Hinweis auf eine Fehlvorstellung (9) */
export function isSureWrong(a: Pick<AnswerRow, 'correctness' | 'confidence'>): boolean {
  return a.confidence === 1 && a.correctness != null && a.correctness < 1
}

/** Name für Fragen ohne Tag */
export const UNTAGGED = 'Ohne Thema'

/**
 * Persönliche Zusammenfassung nach Tags (CLAUDE.md 5.2, 6.6).
 * questionTags[i] = Tags der Frage i, null = nicht bewertet (Umfrage, Infofolie).
 * Grundlage ist Runde 1 (allein) – bei der Teamrunde ist Runde 2 nur Zusatzinfo („verbessert“).
 * Nicht beantwortete Fragen zählen als falsch.
 */
export function buildSummary(
  questionTags: readonly (string[] | null)[],
  answers: readonly AnswerRow[],
): PersonalSummary {
  const round1 = new Map<number, AnswerRow>()
  const round2 = new Map<number, AnswerRow>()
  for (const a of answers) (a.round === 2 ? round2 : round1).set(a.questionIndex, a)
  const tags = new Map<string, TagSummary>()
  const improved: number[] = []
  const sureWrong: number[] = []
  let correct = 0
  let total = 0
  questionTags.forEach((qTags, index) => {
    if (qTags === null) return
    const first = round1.get(index)
    const ok = resultKind(first?.correctness) === 'correct'
    const second = round2.get(index)
    if (!ok && second && resultKind(second.correctness) === 'correct') improved.push(index)
    if (first && isSureWrong(first)) sureWrong.push(index)
    total++
    if (ok) correct++
    for (const tag of qTags.length ? qTags : [UNTAGGED]) {
      const t = tags.get(tag) ?? { tag, correct: 0, total: 0 }
      t.total++
      if (ok) t.correct++
      tags.set(tag, t)
    }
  })
  return { correct, total, byTag: [...tags.values()], improved, sureWrong }
}
