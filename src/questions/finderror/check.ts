import type { CheckResult } from '../../core/types'
import type { FinderrorAnswer, FinderrorQuestion } from './schema'

/** 0/1; die Rückmeldung der getippten Zeile wird angezeigt. */
export function finderrorCheck(q: FinderrorQuestion, answer: FinderrorAnswer): CheckResult {
  const correctness = answer.line === q.errorLine ? 1 : 0
  const feedback = q.lines[answer.line]?.feedback
  return feedback ? { correctness, feedback } : { correctness }
}
