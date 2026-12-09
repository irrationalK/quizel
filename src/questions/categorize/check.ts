import type { CheckResult } from '../../core/types'
import type { CategorizeAnswer, CategorizeQuestion } from './schema'

/** Anteil richtig einsortierter Elemente (nicht einsortierte zählen als falsch). */
export function categorizeCheck(q: CategorizeQuestion, answer: CategorizeAnswer): CheckResult {
  const right = q.items.filter((i) => answer.assignment[i.id] === i.category).length
  return { correctness: right / q.items.length }
}
