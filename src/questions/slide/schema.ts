import { z } from 'zod'
import { baseQuestionShape } from '../../core/questionBase'

/** Infofolie (CLAUDE.md 7.3, Nr. 11): prompt = Inhalt, media optional, keine Antwort. */
export const slideSchema = z.object({
  ...baseQuestionShape,
  type: z.literal('slide'),
  title: z.string().max(120).optional(),
})

export type SlideQuestion = z.infer<typeof slideSchema>

/** Eine Infofolie nimmt keine Antworten an. */
export const slideAnswerSchema = z.never()

export type SlideAnswer = never

export type SlidePublic = { title?: string }
