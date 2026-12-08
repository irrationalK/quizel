import type { CheckResult } from '../../core/types'
import type { TruefalseAnswer, TruefalseQuestion } from './schema'

export function truefalseCheck(q: TruefalseQuestion, answer: TruefalseAnswer): CheckResult {
  if (answer.value === q.correct) return { correctness: 1 }
  return q.feedbackWrong ? { correctness: 0, feedback: q.feedbackWrong } : { correctness: 0 }
}
