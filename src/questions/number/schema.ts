import { z } from 'zod'
import { baseQuestionShape } from '../../core/questionBase'

const finite = z.number().refine(Number.isFinite, 'Bitte eine endliche Zahl angeben.')
const valueSchema = z.union([finite, z.tuple([finite, finite])])

export const numberFieldSchema = z.object({
  label: z.string().min(1, 'Bezeichnung fehlt.').max(30),
  kind: z.enum(['number', 'point']).default('number'),
})

export const numberSchema = z
  .object({
    ...baseQuestionShape,
    type: z.literal('number'),
    fields: z
      .array(numberFieldSchema)
      .min(1, 'Mindestens ein Eingabefeld angeben.')
      .max(6, 'Höchstens 6 Eingabefelder.'),
    /** Lösungen je Feld; leer, wenn „keine Lösung“ richtig ist (nur mit allowNone) */
    solution: z.array(valueSchema).max(6),
    tolerance: z.number().min(0).max(1000).optional(),
    unordered: z.boolean().optional(),
    allowNone: z.boolean().optional(),
  })
  .superRefine((q, ctx) => {
    if (q.solution.length === 0) {
      if (!q.allowNone) {
        ctx.addIssue({
          code: 'custom',
          path: ['solution'],
          message: 'Lösung fehlt. Ist „keine Lösung“ richtig, zusätzlich "allowNone": true setzen.',
        })
      }
      return
    }
    if (q.solution.length !== q.fields.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['solution'],
        message: `Für jedes Eingabefeld genau eine Lösung angeben (${q.fields.length} Felder, ${q.solution.length} Lösungen).`,
      })
      return
    }
    q.fields.forEach((f, i) => {
      const isPoint = Array.isArray(q.solution[i])
      if (isPoint !== (f.kind === 'point')) {
        ctx.addIssue({
          code: 'custom',
          path: ['solution', i],
          message:
            f.kind === 'point'
              ? `Feld „${f.label}“ ist ein Punkt: Lösung als [x, y] angeben.`
              : `Feld „${f.label}“ ist eine Zahl: Lösung als Zahl angeben.`,
        })
      }
    })
  })

export type NumberQuestion = z.infer<typeof numberSchema>
export type NumberField = z.infer<typeof numberFieldSchema>

export const numberAnswerSchema = z.union([
  z.object({ none: z.literal(true) }),
  z.object({ values: z.array(valueSchema.nullable()).max(6) }),
])

export type NumberAnswer = z.infer<typeof numberAnswerSchema>

export type NumberPublic = {
  fields: NumberField[]
  unordered: boolean
  allowNone: boolean
}

/** Lösung, die erst bei der Auflösung veröffentlicht wird */
export type NumberSolution = {
  values: (number | [number, number])[]
  tolerance: number
  unordered: boolean
}
