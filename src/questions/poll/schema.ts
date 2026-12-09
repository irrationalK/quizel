import { z } from 'zod'
import { baseQuestionShape, uniqueIds } from '../../core/questionBase'

/** Umfrage (CLAUDE.md 7.3, Nr. 10): keine richtige Antwort, keine Punkte. */
export const pollSchema = z
  .object({
    ...baseQuestionShape,
    type: z.literal('poll'),
    multi: z.boolean().optional(),
    options: z
      .array(
        z.object({
          id: z.string().min(1).max(32),
          text: z.string().min(1, 'Antworttext fehlt.').max(500),
        }),
      )
      .min(2, 'Mindestens 2 Antworten angeben.')
      .max(6, 'Höchstens 6 Antworten.'),
  })
  .superRefine((q, ctx) => {
    if (!uniqueIds(q.options)) {
      ctx.addIssue({
        code: 'custom',
        path: ['options'],
        message: 'Antwort-IDs müssen eindeutig sein.',
      })
    }
  })

export type PollQuestion = z.infer<typeof pollSchema>

export const pollAnswerSchema = z.object({
  selected: z.array(z.string().max(32)).min(1).max(6),
})

export type PollAnswer = z.infer<typeof pollAnswerSchema>

export type PollPublic = {
  multi: boolean
  options: { id: string; text: string }[]
}
