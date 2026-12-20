// Edge Function kruemel-check (KRUEMEL.md 7), unabhängig von der Laufzeit:
// Kind aus der Sitzung bestimmen, Frage MIT Lösung laden, prüfen, Versuch speichern.
// Die Lösung geht nur zurück, wenn die Frage damit abgeschlossen ist.
import { z } from 'zod'
import { gradeAttempt, type AttemptReveal, type PreviousAttempt } from '../../core/kruemel/grade'
import type { BaseQuestion } from '../../core/types'
import { QUESTION_LOGIC } from '../../questions/logicRegistry'

export type CheckRequest = { assignmentId: string; questionIndex: number; payload: unknown }

export type CheckResponse = {
  attempt: number
  correctness: number | null
  feedback: string | null
  closed: boolean
  late: boolean
  reveal: AttemptReveal | null
}

export type CheckError = { error: string }

/** Fehler einer RPC; message = Schlüssel aus private.fail (z. B. 'question_closed') */
export class RpcError extends Error {}

export type CheckDeps = {
  /** Angemeldete Person aus dem Token, null wenn ungültig */
  getUser(token: string): Promise<{ id: string } | null>
  /** RPC mit dem service_role-Schlüssel; wirft RpcError */
  rpc(name: string, args: Record<string, unknown>): Promise<unknown>
}

const requestSchema = z.object({
  assignmentId: z.uuid(),
  questionIndex: z.number().int().min(0).max(199),
  payload: z.unknown(),
})

const contextSchema = z.object({
  question: z.looseObject({ type: z.string() }),
  attempts: z.array(z.object({ attempt: z.number(), closed: z.boolean() })),
})

const recordSchema = z.object({
  attempt: z.number(),
  correctness: z.number().nullable(),
  closed: z.boolean(),
  late: z.boolean(),
})

/** HTTP-Status je Fehlerschlüssel */
const STATUS: Record<string, number> = {
  bad_request: 400,
  answer_invalid: 400,
  no_answer: 400,
  question_invalid: 400,
  payload_too_large: 413,
  not_signed_in: 401,
  assignment_not_found: 404,
  question_closed: 409,
}

const MAX_PAYLOAD = 20000

export async function handleCheck(
  token: string | null,
  body: unknown,
  deps: CheckDeps,
): Promise<{ status: number; body: CheckResponse | CheckError }> {
  const fail = (error: string) => ({ status: STATUS[error] ?? 500, body: { error } })
  try {
    const req = requestSchema.safeParse(body)
    if (!req.success) return fail('bad_request')
    if (JSON.stringify(req.data.payload ?? null).length > MAX_PAYLOAD) {
      return fail('payload_too_large')
    }
    const user = token ? await deps.getUser(token) : null
    if (!user) return fail('not_signed_in')

    const { assignmentId, questionIndex, payload } = req.data
    const ids = {
      p_user_id: user.id,
      p_assignment_id: assignmentId,
      p_question_index: questionIndex,
    }
    const context = contextSchema.parse(await deps.rpc('kruemel_attempt_context', ids))
    const question = context.question as unknown as BaseQuestion
    const logic = QUESTION_LOGIC[question.type]
    if (!logic) return fail('question_invalid')

    const previous: PreviousAttempt[] = context.attempts
    const graded = gradeAttempt(question, payload, previous, logic)
    if (!graded.ok) return fail(graded.error)

    const saved = recordSchema.parse(
      await deps.rpc('kruemel_record_attempt', {
        ...ids,
        p_payload: payload,
        p_correctness: graded.correctness,
        p_feedback: graded.feedback,
        p_reveal: graded.reveal,
      }),
    )
    return {
      status: 200,
      body: {
        attempt: saved.attempt,
        correctness: saved.correctness,
        feedback: graded.feedback,
        closed: saved.closed,
        late: saved.late,
        reveal: saved.closed ? graded.reveal : null,
      },
    }
  } catch (e) {
    if (e instanceof RpcError && STATUS[e.message]) return fail(e.message)
    console.error('kruemel-check', e)
    return fail('server_error')
  }
}
