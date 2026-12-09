import type { CheckResult } from '../../core/types'
import type { OrderAnswer, OrderQuestion } from './schema'

/** Ist die Antwort eine vollständige Anordnung genau dieser Elemente? */
export function isPermutation(ids: readonly string[], order: readonly string[]): boolean {
  return (
    order.length === ids.length &&
    new Set(order).size === ids.length &&
    order.every((id) => ids.includes(id))
  )
}

/** Alles oder nichts; mit `partial`: Anteil der Elemente an richtiger Position (CLAUDE.md 7.3). */
export function orderCheck(q: OrderQuestion, answer: OrderAnswer): CheckResult {
  const ids = q.items.map((it) => it.id)
  if (!isPermutation(ids, answer.order)) return { correctness: 0 }
  const right = ids.filter((id, i) => answer.order[i] === id).length
  if (right === ids.length) return { correctness: 1 }
  return { correctness: q.partial ? right / ids.length : 0 }
}

/** Schlüssel der Verteilung: ganze Reihenfolge und jede Position */
export const SEQ = 'seq:'
export const POS = 'pos:'

export function orderKeys(answer: OrderAnswer): string[] {
  return [`${SEQ}${answer.order.join(',')}`, ...answer.order.map((id, i) => `${POS}${i}:${id}`)]
}
