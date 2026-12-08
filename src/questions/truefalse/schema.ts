import { z } from 'zod'
import { baseQuestionShape } from '../../core/questionBase'

export const truefalseSchema = z.object({
  ...baseQuestionShape,
  type: z.literal('truefalse'),
  correct: z.boolean(),
  feedbackWrong: z.string().max(500).optional(),
})

export type TruefalseQuestion = z.infer<typeof truefalseSchema>

export const truefalseAnswerSchema = z.object({ value: z.boolean() })

export type TruefalseAnswer = z.infer<typeof truefalseAnswerSchema>

/** Keine öffentlichen Zusatzdaten – die Aussage steht im Aufgabentext. */
export type TruefalsePublic = Record<string, never>
