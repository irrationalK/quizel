import { z } from 'zod'
import { baseQuestionShape, uniqueIds } from '../../core/questionBase'

export const orderItemSchema = z.object({
  id: z.string().min(1).max(32),
  text: z.string().min(1, 'Text fehlt.').max(300),
})

/** Elemente werden in der RICHTIGEN Reihenfolge gespeichert. */
export const orderSchema = z
  .object({
    ...baseQuestionShape,
    type: z.literal('order'),
    items: z
      .array(orderItemSchema)
      .min(2, 'Mindestens 2 Elemente angeben.')
      .max(8, 'Höchstens 8 Elemente.'),
    partial: z.boolean().optional(),
  })
  .superRefine((q, ctx) => {
    if (!uniqueIds(q.items)) {
      ctx.addIssue({
        code: 'custom',
        path: ['items'],
        message: 'Element-IDs müssen eindeutig sein.',
      })
    }
  })

export type OrderQuestion = z.infer<typeof orderSchema>
export type OrderItem = z.infer<typeof orderItemSchema>

export const orderAnswerSchema = z.object({
  order: z.array(z.string().max(32)).max(8),
})

export type OrderAnswer = z.infer<typeof orderAnswerSchema>

/** Elemente in gemischter Reihenfolge (nie die richtige); Buchstaben A, B, … nach dieser Reihenfolge */
export type OrderPublic = { items: OrderItem[] }
