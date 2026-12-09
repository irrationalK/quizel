import { z } from 'zod'
import { baseQuestionShape } from '../../core/questionBase'

/** Fehler finden (CLAUDE.md 7.3, Nr. 9): Rechnung Zeile für Zeile, erste fehlerhafte Zeile antippen. */
export const finderrorSchema = z
  .object({
    ...baseQuestionShape,
    type: z.literal('finderror'),
    lines: z
      .array(
        z.object({
          text: z.string().min(1, 'Zeile ist leer.').max(300),
          feedback: z.string().max(500).optional(),
        }),
      )
      .min(2, 'Mindestens 2 Zeilen angeben.')
      .max(12, 'Höchstens 12 Zeilen.'),
    errorLine: z.number().int().min(0),
  })
  .superRefine((q, ctx) => {
    if (q.errorLine >= q.lines.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['errorLine'],
        message: `„errorLine“ ist der Index der fehlerhaften Zeile (0 bis ${q.lines.length - 1}).`,
      })
    }
  })

export type FinderrorQuestion = z.infer<typeof finderrorSchema>

export const finderrorAnswerSchema = z.object({ line: z.number().int().min(0).max(11) })

export type FinderrorAnswer = z.infer<typeof finderrorAnswerSchema>

/** Nur die Zeilen – ohne Fehlerzeile und Rückmeldungen */
export type FinderrorPublic = { lines: string[] }
