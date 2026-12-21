// Prüfung eines Lernkrümel-Versuchs (rein, ohne Datenbank): wird in der Edge Function
// kruemel-check und im lokalen Backend genutzt. Ob die Frage damit abgeschlossen ist,
// entscheidet verbindlich die Datenbank (kruemel_record_attempt); hier nur zur Vorschau.
import type { BaseQuestion } from '../types'
import type { QuestionLogic } from '../../questions/types'
import { closesQuestion, MAX_ATTEMPTS } from './grading'

/** Lösung und Erklärung – erst sichtbar, wenn die Frage abgeschlossen ist. */
export type AttemptReveal = { solution: unknown; explanation?: string }

export type GradedAttempt =
  | { ok: false; error: 'answer_invalid' | 'no_answer' | 'question_closed' }
  | {
      ok: true
      attempt: number
      /** null bei Umfrage (keine Wertung) */
      correctness: number | null
      feedback: string | null
      closed: boolean
      reveal: AttemptReveal
    }

export type PreviousAttempt = { attempt: number; closed: boolean }

export function gradeAttempt(
  question: BaseQuestion,
  payload: unknown,
  previous: readonly PreviousAttempt[],
  logic: QuestionLogic,
): GradedAttempt {
  if (!logic.hasAnswer) return { ok: false, error: 'no_answer' }
  if (previous.some((p) => p.closed) || previous.length >= MAX_ATTEMPTS) {
    return { ok: false, error: 'question_closed' }
  }
  const parsed = logic.answerSchema.safeParse(payload)
  if (!parsed.success) return { ok: false, error: 'answer_invalid' }

  const attempt = previous.length + 1
  const result = logic.scored ? logic.check(question, parsed.data) : null
  const correctness = result ? Math.min(1, Math.max(0, result.correctness)) : null
  return {
    ok: true,
    attempt,
    correctness,
    feedback: result?.feedback ?? null,
    closed: closesQuestion(question.type, attempt, correctness),
    reveal: {
      solution: logic.solution(question),
      ...(question.explanation ? { explanation: question.explanation } : {}),
    },
  }
}
