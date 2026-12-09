import { z } from 'zod'
import { baseQuestionShape, mediaSchema } from '../../core/questionBase'
import type { Media } from '../../core/types'

export const pinTargetSchema = z.object({
  x: z.number(),
  y: z.number(),
  dx: z.number().positive('Toleranz dx muss größer als 0 sein.'),
  dy: z.number().positive('Toleranz dy muss größer als 0 sein.'),
  label: z.string().max(40).optional(),
})

export const pinSchema = z
  .object({
    ...baseQuestionShape,
    type: z.literal('pin'),
    board: mediaSchema,
    targets: z
      .array(pinTargetSchema)
      .min(1, 'Mindestens ein Ziel angeben.')
      .max(10, 'Höchstens 10 Ziele.'),
    maxPins: z.number().int().min(1).max(10),
    showPinCount: z.boolean().optional(),
  })
  .superRefine((q, ctx) => {
    if (q.maxPins < q.targets.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['maxPins'],
        message: `maxPins muss mindestens so groß sein wie die Zahl der Ziele (${q.targets.length}).`,
      })
    }
    q.targets.forEach((t, i) => {
      const [u, v] = toUnit(q.board, t.x, t.y)
      if (u < 0 || u > 1 || v < 0 || v > 1) {
        ctx.addIssue({
          code: 'custom',
          path: ['targets', i],
          message:
            q.board.kind === 'image'
              ? 'Bei Bildern liegen Ziele zwischen 0 und 1 (relativ zur Bildgröße).'
              : 'Das Ziel liegt außerhalb des Ausschnitts (viewport).',
        })
      }
    })
  })

export type PinQuestion = z.infer<typeof pinSchema>
export type PinTarget = z.infer<typeof pinTargetSchema>
export type Pin = { x: number; y: number }

export const pinAnswerSchema = z.object({
  pins: z.array(z.object({ x: z.number(), y: z.number() })).max(10),
})

export type PinAnswer = z.infer<typeof pinAnswerSchema>

export type PinPublic = {
  board: Media
  maxPins: number
  /** nur bei showPinCount: Anzahl der gesuchten Punkte */
  targetCount: number | null
}

/**
 * Board-Koordinaten → Einheitsquadrat (u nach rechts, v nach unten, je 0..1).
 * Graph: Koordinatensystem des Ausschnitts; Bild: x, y sind schon relativ (y von oben).
 */
export function toUnit(board: Media, x: number, y: number): [number, number] {
  if (board.kind === 'image') return [x, y]
  const [x0, x1, y0, y1] = board.viewport
  return [(x - x0) / (x1 - x0), (y1 - y) / (y1 - y0)]
}

export function fromUnit(board: Media, u: number, v: number): Pin {
  if (board.kind === 'image') return { x: u, y: v }
  const [x0, x1, y0, y1] = board.viewport
  return { x: x0 + u * (x1 - x0), y: y1 - v * (y1 - y0) }
}
