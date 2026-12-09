import { z } from 'zod'
import { baseQuestionShape, contentSchema } from '../../core/questionBase'
import type { Content } from '../../core/types'

/** Zuordnen (CLAUDE.md 7.3, Nr. 6): Paare links ↔ rechts, Inhalt Text oder Graph. */
export const matchSchema = z.object({
  ...baseQuestionShape,
  type: z.literal('match'),
  pairs: z
    .array(z.object({ left: contentSchema, right: contentSchema }))
    .min(2, 'Mindestens 2 Paare angeben.')
    .max(6, 'Höchstens 6 Paare.'),
  partial: z.boolean().optional(),
})

export type MatchQuestion = z.infer<typeof matchSchema>

/** [Index links, Index rechts in der öffentlichen Reihenfolge] – jedes Element höchstens einmal */
export const matchAnswerSchema = z
  .object({
    pairs: z
      .array(z.tuple([z.number().int().min(0).max(5), z.number().int().min(0).max(5)]))
      .max(6),
  })
  .refine(
    (a) =>
      new Set(a.pairs.map((p) => p[0])).size === a.pairs.length &&
      new Set(a.pairs.map((p) => p[1])).size === a.pairs.length,
    { message: 'Jedes Element darf nur einmal zugeordnet werden.' },
  )

export type MatchAnswer = z.infer<typeof matchAnswerSchema>

/** links in Originalreihenfolge, rechts nach Inhalt sortiert (verrät keine Paare) */
export type MatchPublic = { left: Content[]; right: Content[] }
