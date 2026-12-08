import { z } from 'zod'

const graphSchema = z.object({
  kind: z.literal('graph'),
  viewport: z.tuple([z.number(), z.number(), z.number(), z.number()]),
  grid: z.boolean().optional(),
  functions: z
    .array(
      z.object({
        term: z.string().min(1).max(200),
        color: z.string().max(40).optional(),
        label: z.string().max(60).optional(),
        domain: z.tuple([z.number(), z.number()]).optional(),
      }),
    )
    .max(6),
  points: z
    .array(z.object({ x: z.number(), y: z.number(), label: z.string().max(40).optional() }))
    .max(20)
    .optional(),
})

const imageSchema = z.object({
  kind: z.literal('image'),
  src: z.url().max(2000),
  alt: z.string().min(1, 'Bitte einen Alternativtext angeben.').max(300),
})

export const mediaSchema = z.discriminatedUnion('kind', [graphSchema, imageSchema])

/** Gemeinsame Felder jeder Frage (CLAUDE.md 7.1) – Typen erweitern dieses Schema. */
export const baseQuestionShape = {
  id: z.string().min(1).max(64),
  prompt: z.string().max(2000),
  media: mediaSchema.optional(),
  timeLimit: z.number().int().min(5).max(600).optional(),
  points: z.number().int().min(0).max(10000).optional(),
  tags: z.array(z.string().min(1).max(60)).max(10).optional(),
  explanation: z.string().max(2000).optional(),
}

/** Prüft, dass IDs innerhalb einer Liste eindeutig sind. */
export function uniqueIds<T extends { id: string }>(items: T[]): boolean {
  return new Set(items.map((i) => i.id)).size === items.length
}
