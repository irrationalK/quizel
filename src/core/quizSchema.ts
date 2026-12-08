import { z } from 'zod'
import { QUESTION_LOGIC } from '../questions/logicRegistry'
import { settingsSchema, type PartialSettings } from './settings'
import type { BaseQuestion, QuestionType } from './types'

// Deutsche Standard-Fehlermeldungen von zod
z.config(z.locales.de())

const TYPE_NAMES: Record<QuestionType, string> = {
  mc: 'Multiple Choice',
  truefalse: 'Richtig/Falsch',
  order: 'Reihenfolge',
  pin: 'Anpinnen',
  number: 'Zahleneingabe',
  match: 'Zuordnen',
  categorize: 'Kategorien',
  slider: 'Schieberegler',
  finderror: 'Fehler finden',
  poll: 'Umfrage',
  slide: 'Infofolie',
}

export type Question = BaseQuestion & Record<string, unknown>

export type QuizContent = {
  title: string
  description?: string
  tags: string[]
  settings: PartialSettings
  questions: Question[]
}

export type ParseResult<T> = { ok: true; value: T } | { ok: false; errors: string[] }

const quizFileSchema = z.object({
  format: z.literal('quizel', { error: 'Das Feld "format" muss "quizel" sein.' }),
  version: z.literal(1, { error: 'Nur Version 1 wird unterstützt.' }),
  title: z.string().trim().min(1, 'Titel fehlt.').max(200),
  description: z.string().max(2000).optional(),
  tags: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  settings: settingsSchema.optional(),
  questions: z.array(z.unknown()).min(1, 'Das Quiz braucht mindestens eine Frage.').max(200),
})

/** Pfad wie ['options', 1, 'text'] → „options[2].text“ (für Menschen 1-basiert) */
function formatPath(path: readonly PropertyKey[]): string {
  return path
    .map((p, i) => (typeof p === 'number' ? `[${p + 1}]` : `${i > 0 ? '.' : ''}${String(p)}`))
    .join('')
}

function issueText(prefix: string, issue: z.core.$ZodIssue): string {
  const field = formatPath(issue.path)
  return `${prefix}${field ? `Feld „${field}“: ` : ''}${issue.message}`
}

/** Prüft eine einzelne Frage mit dem Schema ihres Aufgabentyps. */
export function parseQuestion(raw: unknown, index: number): ParseResult<Question> {
  const label = `Frage ${index + 1}`
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, errors: [`${label}: muss ein Objekt sein.`] }
  }
  const type = (raw as { type?: unknown }).type
  if (typeof type !== 'string') {
    return { ok: false, errors: [`${label}: Feld „type“ fehlt.`] }
  }
  const logic = QUESTION_LOGIC[type as QuestionType]
  if (!logic) {
    const known = type in TYPE_NAMES
    return {
      ok: false,
      errors: [
        known
          ? `${label}: Der Aufgabentyp „${type}“ (${TYPE_NAMES[type as QuestionType]}) wird noch nicht unterstützt.`
          : `${label}: Unbekannter Aufgabentyp „${type}“.`,
      ],
    }
  }
  const result = logic.schema.safeParse(raw)
  if (!result.success) {
    return {
      ok: false,
      errors: result.error.issues.map((i) => issueText(`${label} (${logic.label}): `, i)),
    }
  }
  return { ok: true, value: result.data as Question }
}

/** Prüft eine Liste von Fragen (auch für gespeicherte Quizze). */
export function parseQuestions(raw: readonly unknown[]): ParseResult<Question[]> {
  const errors: string[] = []
  const questions: Question[] = []
  raw.forEach((q, i) => {
    const r = parseQuestion(q, i)
    if (r.ok) questions.push(r.value)
    else errors.push(...r.errors)
  })
  const ids = new Map<string, number>()
  questions.forEach((q, i) => {
    if (ids.has(q.id)) {
      errors.push(
        `Frage ${i + 1}: Die ID „${q.id}“ kommt schon bei Frage ${ids.get(q.id)! + 1} vor.`,
      )
    } else ids.set(q.id, i)
  })
  return errors.length ? { ok: false, errors } : { ok: true, value: questions }
}

/** Prüft eine Quiz-Datei (CLAUDE.md 8). */
export function parseQuizFile(raw: unknown): ParseResult<QuizContent> {
  const base = quizFileSchema.safeParse(raw)
  if (!base.success) {
    return { ok: false, errors: base.error.issues.map((i) => issueText('', i)) }
  }
  const questions = parseQuestions(base.data.questions)
  if (!questions.ok) return questions
  return {
    ok: true,
    value: {
      title: base.data.title,
      description: base.data.description,
      tags: base.data.tags ?? [],
      settings: base.data.settings ?? {},
      questions: questions.value,
    },
  }
}

/** Liest JSON-Text ein; Syntaxfehler werden verständlich gemeldet. */
export function parseQuizJson(text: string): ParseResult<QuizContent> {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch (e) {
    const detail = e instanceof Error ? e.message : ''
    return {
      ok: false,
      errors: [`Die Datei ist kein gültiges JSON. ${detail}`.trim()],
    }
  }
  return parseQuizFile(raw)
}

/** Erzeugt das Austauschformat (CLAUDE.md 8). */
export function toQuizFile(quiz: QuizContent) {
  return {
    format: 'quizel' as const,
    version: 1 as const,
    title: quiz.title,
    ...(quiz.description ? { description: quiz.description } : {}),
    tags: quiz.tags,
    settings: quiz.settings,
    questions: quiz.questions,
  }
}
