import { z } from 'zod'
import { baseQuestionShape, uniqueIds } from '../../core/questionBase'

export const mcOptionSchema = z.object({
  id: z.string().min(1).max(32),
  text: z.string().min(1, 'Antworttext fehlt.').max(500),
  correct: z.boolean(),
  feedback: z.string().max(500).optional(),
})

export const mcSchema = z
  .object({
    ...baseQuestionShape,
    type: z.literal('mc'),
    multi: z.boolean().default(false),
    partial: z.boolean().optional(),
    options: z
      .array(mcOptionSchema)
      .min(2, 'Mindestens 2 Antworten angeben.')
      .max(6, 'Höchstens 6 Antworten.'),
  })
  .superRefine((q, ctx) => {
    const correct = q.options.filter((o) => o.correct).length
    if (correct === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['options'],
        message: 'Mindestens eine Antwort muss richtig sein.',
      })
    }
    if (!q.multi && correct > 1) {
      ctx.addIssue({
        code: 'custom',
        path: ['options'],
        message: 'Bei Einzelwahl genau eine richtige Antwort angeben (oder "multi": true).',
      })
    }
    if (!uniqueIds(q.options)) {
      ctx.addIssue({
        code: 'custom',
        path: ['options'],
        message: 'Antwort-IDs müssen eindeutig sein.',
      })
    }
  })

export type McQuestion = z.infer<typeof mcSchema>

export const mcAnswerSchema = z.object({
  selected: z.array(z.string().max(32)).max(6),
})

export type McAnswer = z.infer<typeof mcAnswerSchema>

export type McPublic = {
  multi: boolean
  options: { id: string; text: string }[]
}
