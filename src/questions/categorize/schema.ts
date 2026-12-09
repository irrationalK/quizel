import { z } from 'zod'
import { baseQuestionShape, contentSchema, uniqueIds } from '../../core/questionBase'
import type { Content } from '../../core/types'

/** In Kategorien sortieren (CLAUDE.md 7.3, Nr. 7) */
export const categorizeSchema = z
  .object({
    ...baseQuestionShape,
    type: z.literal('categorize'),
    categories: z
      .array(z.object({ id: z.string().min(1).max(32), label: z.string().min(1).max(80) }))
      .min(2, 'Mindestens 2 Kategorien angeben.')
      .max(4, 'Höchstens 4 Kategorien.'),
    items: z
      .array(
        z.object({
          id: z.string().min(1).max(32),
          content: contentSchema,
          category: z.string().min(1).max(32),
        }),
      )
      .min(3, 'Mindestens 3 Elemente angeben.')
      .max(8, 'Höchstens 8 Elemente.'),
  })
  .superRefine((q, ctx) => {
    if (!uniqueIds(q.categories)) {
      ctx.addIssue({
        code: 'custom',
        path: ['categories'],
        message: 'Kategorie-IDs müssen eindeutig sein.',
      })
    }
    if (!uniqueIds(q.items)) {
      ctx.addIssue({
        code: 'custom',
        path: ['items'],
        message: 'Element-IDs müssen eindeutig sein.',
      })
    }
    const ids = new Set(q.categories.map((c) => c.id))
    q.items.forEach((item, i) => {
      if (!ids.has(item.category)) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', i, 'category'],
          message: `Die Kategorie „${item.category}“ gibt es nicht.`,
        })
      }
    })
  })

export type CategorizeQuestion = z.infer<typeof categorizeSchema>

export const categorizeAnswerSchema = z.object({
  assignment: z
    .record(z.string().max(32), z.string().max(32))
    .refine((a) => Object.keys(a).length <= 8, { message: 'Zu viele Elemente.' }),
})

export type CategorizeAnswer = z.infer<typeof categorizeAnswerSchema>

/** Elemente nach Inhalt sortiert und ohne Kategorie */
export type CategorizePublic = {
  categories: { id: string; label: string }[]
  items: { id: string; content: Content }[]
}
