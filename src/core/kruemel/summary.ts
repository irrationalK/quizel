// Ergebnisseite einer Hausaufgabe (KRUEMEL.md 5): Prozent, „x von y richtig“,
// Diagnose nach Themen auf Basis der gewerteten (besten) Ergebnisse, „in Versuch 2 verbessert“.
import { assignmentScore, bestByQuestion, isGraded, type Attempt } from './grading'

export type KruemelSummary = {
  score: number
  /** gewertete Fragen vollständig richtig */
  correct: number
  graded: number
  tags: { tag: string; correct: number; total: number }[]
  /** im 2. Versuch besser als im 1. */
  improved: number
}

export function kruemelSummary(
  questions: readonly { type: string; tags?: string[] }[],
  attempts: readonly Attempt[],
): KruemelSummary {
  const types = questions.map((q) => q.type)
  const best = bestByQuestion([...attempts])
  const tags = new Map<string, { correct: number; total: number }>()
  let correct = 0
  let graded = 0
  questions.forEach((q, i) => {
    if (!isGraded(q.type)) return
    graded++
    const ok = (best.get(i) ?? 0) >= 1
    if (ok) correct++
    for (const tag of q.tags ?? []) {
      const t = tags.get(tag) ?? { correct: 0, total: 0 }
      t.total++
      if (ok) t.correct++
      tags.set(tag, t)
    }
  })
  let improved = 0
  questions.forEach((_, i) => {
    const first = attempts.find((a) => a.questionIndex === i && a.attempt === 1)
    const second = attempts.find((a) => a.questionIndex === i && a.attempt === 2)
    if (first && second && (second.correctness ?? 0) > (first.correctness ?? 0)) improved++
  })
  return {
    score: assignmentScore(types, [...attempts]),
    correct,
    graded,
    tags: [...tags.entries()].map(([tag, v]) => ({ tag, ...v })),
    improved,
  }
}
