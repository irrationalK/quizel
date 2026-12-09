import { z } from 'zod'
import { baseQuestionShape, graphSchemaWith } from '../../core/questionBase'
import type { GraphSpec } from '../../core/types'
import { termError } from '../../math/terms'

/** Parameter des Live-Graphen: ein Buchstabe außer x und e */
const PARAMETER = /^[a-df-wyzA-Z]$/
const PARAMETER_LETTERS = [...'abcdfghijklmnopqrstuvwyzABCDEFGHIJKLMNOPQRSTUVWXYZ']

const liveGraphSchema = graphSchemaWith(['x', ...PARAMETER_LETTERS])
  .extend({
    parameter: z.string().regex(PARAMETER, 'Parameter: ein Buchstabe außer x und e, z. B. „a“.'),
  })
  .superRefine((g, ctx) => {
    g.functions.forEach((f, i) => {
      const error = termError(f.term, ['x', g.parameter])
      if (error) ctx.addIssue({ code: 'custom', path: ['functions', i, 'term'], message: error })
    })
  })

/** Schieberegler (CLAUDE.md 7.3, Nr. 8) */
export const sliderSchema = z
  .object({
    ...baseQuestionShape,
    type: z.literal('slider'),
    min: z.number(),
    max: z.number(),
    step: z.number().positive('„step“ muss größer als 0 sein.'),
    solution: z.number(),
    tolerance: z.number().min(0),
    /** außerhalb der Toleranz linear abfallend bis 0 bei doppelter Toleranz */
    partial: z.boolean().optional(),
    liveGraph: liveGraphSchema.optional(),
  })
  .superRefine((q, ctx) => {
    if (q.min >= q.max) {
      ctx.addIssue({ code: 'custom', path: ['max'], message: '„max“ muss größer als „min“ sein.' })
      return
    }
    if ((q.max - q.min) / q.step > 10000) {
      ctx.addIssue({
        code: 'custom',
        path: ['step'],
        message: 'Zu viele Stufen – „step“ größer wählen.',
      })
    }
    if (q.solution < q.min || q.solution > q.max) {
      ctx.addIssue({
        code: 'custom',
        path: ['solution'],
        message: 'Die Lösung muss zwischen „min“ und „max“ liegen.',
      })
    }
  })

export type SliderQuestion = z.infer<typeof sliderSchema>

export const sliderAnswerSchema = z.object({ value: z.number().finite() })

export type SliderAnswer = z.infer<typeof sliderAnswerSchema>

export type SliderPublic = {
  min: number
  max: number
  step: number
  liveGraph?: GraphSpec & { parameter: string }
}

export type SliderSolution = { value: number; tolerance: number }
