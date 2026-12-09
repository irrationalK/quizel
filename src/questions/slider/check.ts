import type { CheckResult } from '../../core/types'
import type { SliderAnswer, SliderQuestion } from './schema'

const EPS = 1e-9

/** 1 innerhalb der Toleranz; mit `partial` linear abfallend bis 0 bei doppelter Toleranz. */
export function sliderCheck(q: SliderQuestion, answer: SliderAnswer): CheckResult {
  const value = Math.min(q.max, Math.max(q.min, answer.value))
  const d = Math.abs(value - q.solution)
  if (d <= q.tolerance + EPS) return { correctness: 1 }
  if (q.partial && q.tolerance > 0 && d < 2 * q.tolerance) {
    return { correctness: 1 - (d - q.tolerance) / q.tolerance }
  }
  return { correctness: 0 }
}
