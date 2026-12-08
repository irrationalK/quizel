import type { CheckResult } from '../../core/types'
import type { McAnswer, McQuestion } from './schema'

/**
 * Einzelwahl: 0/1. Mehrfachwahl mit partial: (richtig gewählt − falsch gewählt) / Anzahl richtige,
 * mindestens 0; ohne partial: alles oder nichts (CLAUDE.md 7.3).
 */
export function mcCheck(q: McQuestion, answer: McAnswer): CheckResult {
  const known = new Map(q.options.map((o) => [o.id, o]))
  const selected = [...new Set(answer.selected)].filter((id) => known.has(id))
  const correctIds = q.options.filter((o) => o.correct).map((o) => o.id)
  const rightChosen = selected.filter((id) => known.get(id)!.correct).length
  const wrongChosen = selected.length - rightChosen

  let correctness: number
  if (!q.multi) {
    correctness = selected.length === 1 && rightChosen === 1 ? 1 : 0
  } else if (q.partial) {
    correctness = Math.max(0, (rightChosen - wrongChosen) / correctIds.length)
  } else {
    correctness = wrongChosen === 0 && rightChosen === correctIds.length ? 1 : 0
  }

  // Rückmeldung zur ersten gewählten falschen Option (typischer Fehler)
  const feedback = selected
    .map((id) => known.get(id)!)
    .find((o) => !o.correct && o.feedback)?.feedback

  return feedback ? { correctness, feedback } : { correctness }
}
