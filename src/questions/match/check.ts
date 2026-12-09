import type { CheckResult } from '../../core/types'
import { rightOrder } from './publicPart'
import type { MatchAnswer, MatchQuestion } from './schema'

/** Index rechts (öffentlich) je linkem Element – die Lösung */
export function matchSolution(q: MatchQuestion): number[] {
  const order = rightOrder(q)
  return q.pairs.map((_, l) => order.indexOf(l))
}

/** Anteil richtiger Paare; ohne `partial` alles oder nichts. */
export function matchCheck(q: MatchQuestion, answer: MatchAnswer): CheckResult {
  const order = rightOrder(q)
  const right = answer.pairs.filter(([l, r]) => l < q.pairs.length && order[r] === l).length
  const share = right / q.pairs.length
  return { correctness: q.partial ? share : share === 1 ? 1 : 0 }
}
