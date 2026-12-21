/**
 * Reine Funktionen für den Quiz-Editor: Fragen hinzufügen, duplizieren, löschen,
 * verschieben und prüfen. Der Editor hält immer einen (evtl. unvollständigen) Entwurf.
 */
import { parseQuestion, type Question } from '../../core/quizSchema'
import { DEFAULT_SETTINGS, type GameSettings, type PartialSettings } from '../../core/settings'
import type { QuestionType } from '../../core/types'
import { getLogic } from '../../questions/logicRegistry'

export type EditorQuiz = {
  title: string
  description: string
  tags: string[]
  settings: PartialSettings
  questions: Question[]
}

/** Kurze, zufällige ID, die im Quiz noch nicht vorkommt */
export function newQuestionId(
  existing: readonly { id: string }[],
  random: () => number = Math.random,
): string {
  const taken = new Set(existing.map((q) => q.id))
  for (;;) {
    const id =
      'q' +
      Math.floor(random() * 36 ** 6)
        .toString(36)
        .padStart(6, '0')
    if (!taken.has(id)) return id
  }
}

export function createQuestion(type: QuestionType, existing: readonly { id: string }[]): Question {
  return getLogic(type).template(newQuestionId(existing)) as Question
}

/** Neue Frage nach `after` einfügen (Standard: ans Ende). Gibt den neuen Index zurück. */
export function addQuestion(
  quiz: EditorQuiz,
  type: QuestionType,
  after = quiz.questions.length - 1,
): { quiz: EditorQuiz; index: number } {
  const q = createQuestion(type, quiz.questions)
  const index = Math.min(after + 1, quiz.questions.length)
  const questions = [...quiz.questions]
  questions.splice(index, 0, q)
  return { quiz: { ...quiz, questions }, index }
}

export function duplicateQuestion(quiz: EditorQuiz, index: number): EditorQuiz {
  const copy = { ...structuredClone(quiz.questions[index]), id: newQuestionId(quiz.questions) }
  const questions = [...quiz.questions]
  questions.splice(index + 1, 0, copy)
  return { ...quiz, questions }
}

export function removeQuestion(quiz: EditorQuiz, index: number): EditorQuiz {
  return { ...quiz, questions: quiz.questions.filter((_, i) => i !== index) }
}

/** Gelöschte Frage wieder an ihre alte Stelle setzen („Rückgängig“) */
export function insertQuestion(quiz: EditorQuiz, question: Question, index: number): EditorQuiz {
  const questions = [...quiz.questions]
  questions.splice(Math.min(Math.max(index, 0), questions.length), 0, question)
  return { ...quiz, questions }
}

export function moveQuestion(quiz: EditorQuiz, from: number, to: number): EditorQuiz {
  if (to < 0 || to >= quiz.questions.length || from === to) return quiz
  const questions = [...quiz.questions]
  const [q] = questions.splice(from, 1)
  questions.splice(to, 0, q)
  return { ...quiz, questions }
}

export function updateQuestion(quiz: EditorQuiz, index: number, q: Question): EditorQuiz {
  return { ...quiz, questions: quiz.questions.map((old, i) => (i === index ? q : old)) }
}

export type QuizIssues = {
  /** Fehler am Quiz selbst (Titel, keine Fragen) */
  quiz: string[]
  /** Fehler je Frage (gleicher Index wie questions) */
  questions: string[][]
  count: number
}

/** Prüft den Entwurf wie der Import; Meldungen ohne „Frage n:“-Präfix je Frage. */
export function validateQuiz(quiz: EditorQuiz): QuizIssues {
  const issues: string[] = []
  if (!quiz.title.trim()) issues.push('Titel fehlt.')
  if (quiz.questions.length === 0) issues.push('Das Quiz braucht mindestens eine Frage.')
  const seen = new Map<string, number>()
  const questions = quiz.questions.map((q, i) => {
    const r = parseQuestion(q, i)
    const errors = r.ok ? [] : r.errors.map((e) => friendlyIssue(stripPrefix(e)))
    const prev = seen.get(q.id)
    if (prev !== undefined) errors.push(`Die ID „${q.id}“ kommt schon bei Frage ${prev + 1} vor.`)
    else seen.set(q.id, i)
    return errors
  })
  return {
    quiz: issues,
    questions,
    count: issues.length + questions.reduce((n, e) => n + e.length, 0),
  }
}

/** „Frage 3 (Multiple Choice): Feld …“ → „Feld …“ */
function stripPrefix(message: string): string {
  return message.replace(/^Frage \d+( \([^)]*\))?: /, '')
}

/** Bezeichnungen der Listenfelder für Meldungen im Editor */
const FIELD_NAMES: Record<string, [single: string, plural: string, letters?: boolean]> = {
  options: ['Antwort', 'Antworten', true],
  items: ['Element', 'Elemente'],
  lines: ['Zeile', 'Zeilen'],
  pairs: ['Paar', 'Paare'],
  categories: ['Kategorie', 'Kategorien'],
  fields: ['Eingabefeld', 'Eingabefelder'],
  targets: ['Ziel', 'Ziele'],
  functions: ['Funktion', 'Funktionen'],
  points: ['Punkt', 'Punkte'],
}
const LETTERS = 'ABCDEF'

/**
 * „Feld „options[2].text“: Antworttext fehlt.“ → „Antwort B: Antworttext fehlt.“
 * (Pfade aus dem Import sind 1-basiert.) Unbekannte Felder bleiben unverändert.
 */
export function friendlyIssue(message: string): string {
  const m = /^Feld „([^“]+)“: (.*)$/s.exec(message)
  if (!m) return message
  const [, path, text] = m
  const parts = [...path.matchAll(/([a-zA-Z]+)(?:\[(\d+)\])?/g)]
  const names: string[] = []
  for (const [, key, n] of parts) {
    const field = FIELD_NAMES[key]
    if (!field) continue
    if (n === undefined) names.push(field[1])
    else names.push(`${field[0]} ${field[2] ? (LETTERS[Number(n) - 1] ?? n) : n}`)
  }
  return names.length ? `${names.join(', ')}: ${text}` : message
}

/** Gültige Frage für die Vorschau – oder null */
export function parsedQuestion(q: Question, index: number): Question | null {
  const r = parseQuestion(q, index)
  return r.ok ? r.value : null
}

/** Aufgabentext als kurze Vorschau ohne Formel-Zeichen */
export function snippet(q: Question): string {
  const text = (q.type === 'slide' && typeof q.title === 'string' && q.title) || q.prompt
  const plain = text.replace(/\$+/g, '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim()
  return plain.length > 70 ? plain.slice(0, 68) + ' …' : plain || '(ohne Text)'
}

/** Nur Abweichungen vom Standard speichern – das Quiz bleibt schlank */
export function diffSettings(s: GameSettings): PartialSettings {
  return Object.fromEntries(
    Object.entries(s).filter(([k, v]) => DEFAULT_SETTINGS[k as keyof GameSettings] !== v),
  ) as PartialSettings
}
