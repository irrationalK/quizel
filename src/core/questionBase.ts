import { z } from 'zod'
import { termError } from '../math/terms'

/** Viewport [xmin, xmax, ymin, ymax] mit xmin < xmax und ymin < ymax */
const viewportSchema = z
  .tuple([z.number(), z.number(), z.number(), z.number()])
  .refine(([x0, x1, y0, y1]) => x0 < x1 && y0 < y1, {
    message: 'Der Ausschnitt braucht xmin < xmax und ymin < ymax.',
  })

/** Funktionsterm in mathjs-Syntax mit der Variablen x (und ggf. weiteren Parametern) */
function termSchemaWith(variables: readonly string[]) {
  return z
    .string()
    .min(1)
    .max(200)
    .superRefine((term, ctx) => {
      const error = termError(term, variables)
      if (error) ctx.addIssue({ code: 'custom', message: error })
    })
}

/**
 * Bildquelle: Datei, die mit der App ausgeliefert wird (z. B. `examples/parabel.png`),
 * oder ein öffentliches Bild aus Supabase Storage. Fremde Webadressen sind nicht erlaubt,
 * damit die Handys keine Daten an fremde Server senden (CLAUDE.md 10).
 */
const LOCAL_IMAGE = /^(?!.*\.\.)[a-zA-Z0-9_-]+(\/[a-zA-Z0-9_.-]+)*\.(png|jpe?g|webp|svg|gif)$/
const STORAGE_IMAGE = /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/[^\s?#]+$/
export function isAllowedImageSrc(src: string): boolean {
  return LOCAL_IMAGE.test(src) || STORAGE_IMAGE.test(src)
}
const imageSrcSchema = z.string().max(2000).refine(isAllowedImageSrc, {
  message:
    'Bilder nur aus der App (z. B. „examples/bild.png“) oder aus Supabase Storage – keine fremden Webadressen.',
})

/**
 * Funktionsgraph (CLAUDE.md 7.2). `variables`: erlaubte Variablen in den Termen –
 * Standard nur x; der Schieberegler erlaubt zusätzlich seinen Parameter.
 */
export function graphSchemaWith(variables: readonly string[] = ['x']) {
  return z.object({
    kind: z.literal('graph'),
    viewport: viewportSchema,
    grid: z.boolean().optional(),
    functions: z
      .array(
        z.object({
          term: termSchemaWith(variables),
          color: z.string().max(40).optional(),
          label: z.string().max(60).optional(),
          domain: z
            .tuple([z.number(), z.number()])
            .refine(([a, b]) => a < b, { message: 'Der Definitionsbereich braucht von < bis.' })
            .optional(),
        }),
      )
      .max(6),
    points: z
      .array(z.object({ x: z.number(), y: z.number(), label: z.string().max(40).optional() }))
      .max(20)
      .optional(),
    segments: z
      .array(
        z.object({
          from: coordSchema,
          to: coordSchema,
          color: z.string().max(40).optional(),
          dashed: z.boolean().optional(),
          label: z.string().max(40).optional(),
        }),
      )
      .max(40)
      .optional(),
    polygons: z
      .array(
        z.object({
          points: z
            .array(coordSchema)
            .min(3, 'Ein Vieleck braucht mindestens 3 Ecken.')
            .max(20, 'Ein Vieleck hat höchstens 20 Ecken.'),
          color: z.string().max(40).optional(),
          fill: z.boolean().optional(),
          label: z.string().max(40).optional(),
        }),
      )
      .max(10)
      .optional(),
    axes: z.boolean().optional(),
  })
}

/** Punkt als [x, y] (Strecken, Vielecke) */
const coordSchema = z.tuple([z.number(), z.number()])

export const graphSchema = graphSchemaWith()

const imageSchema = z.object({
  kind: z.literal('image'),
  src: imageSrcSchema,
  alt: z.string().min(1, 'Bitte einen Alternativtext angeben.').max(300),
})

export const mediaSchema = z.discriminatedUnion('kind', [graphSchema, imageSchema])

/** Inhalt, der Text ODER Graph sein kann (Zuordnen, Kategorien – CLAUDE.md 7.2) */
export const contentSchema = z
  .object({ text: z.string().min(1).max(500).optional(), graph: graphSchema.optional() })
  .refine((c) => c.text !== undefined || c.graph !== undefined, {
    message: 'Inhalt braucht „text“ oder „graph“.',
  })

/** Gemeinsame Felder jeder Frage (CLAUDE.md 7.1) – Typen erweitern dieses Schema. */
export const baseQuestionShape = {
  id: z.string().min(1).max(64),
  prompt: z.string().max(2000),
  media: mediaSchema.optional(),
  timeLimit: z.number().int().min(5).max(600).nullable().optional(),
  points: z.number().int().min(0).max(10000).optional(),
  tags: z.array(z.string().min(1).max(60)).max(10).optional(),
  explanation: z.string().max(2000).optional(),
}

/** Prüft, dass IDs innerhalb einer Liste eindeutig sind. */
export function uniqueIds<T extends { id: string }>(items: T[]): boolean {
  return new Set(items.map((i) => i.id)).size === items.length
}
