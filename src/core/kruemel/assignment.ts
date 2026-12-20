// Hausaufgaben (KRUEMEL.md 4): Schnappschuss beim Aufgeben, Standard-Zeiten, Übersicht je Kind.
import type { BaseQuestion, PublicQuestion } from '../types'
import type { QuestionLogic } from '../../questions/types'
import { assignmentScore, assignmentStatus, bestByQuestion, finishedAt, isGraded } from './grading'
import type { AssignmentStatus, Attempt } from './grading'

export type AssignmentSettings = {
  /** Antwortreihenfolge pro Gerät mischen (Standard an) */
  shuffleOptions: boolean
}

export const DEFAULT_ASSIGNMENT_SETTINGS: AssignmentSettings = { shuffleOptions: true }

/** Öffentlicher Teil einer Frage (ohne Lösung, ohne Zeitlimit und Punkte). */
export function assignmentPublicQuestion(
  q: BaseQuestion,
  index: number,
  logic: QuestionLogic,
): PublicQuestion {
  return {
    index,
    id: q.id,
    type: q.type,
    prompt: q.prompt,
    ...(q.media ? { media: q.media } : {}),
    tags: q.tags ?? [],
    timeLimit: null,
    points: 0,
    data: logic.publicPart(q),
  }
}

export function assignmentSnapshot(
  questions: readonly BaseQuestion[],
  getLogic: (q: BaseQuestion) => QuestionLogic,
): { questions: BaseQuestion[]; publicQuestions: PublicQuestion[] } {
  return {
    questions: [...questions],
    publicQuestions: questions.map((q, i) => assignmentPublicQuestion(q, i, getLogic(q))),
  }
}

/** Standard-Frist: in 7 Tagen um 8:00 Uhr (Ortszeit). */
export function defaultDueAt(now: Date): Date {
  const due = new Date(now)
  due.setDate(due.getDate() + 7)
  due.setHours(8, 0, 0, 0)
  return due
}

/** Wert für <input type="datetime-local"> in Ortszeit, z. B. 2027-01-12T08:00 */
export function toLocalInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`
}

/** Eingabe aus <input type="datetime-local"> (Ortszeit); null wenn leer/ungültig */
export function fromLocalInput(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return null
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Felder beim Aufgeben prüfen; leere Liste = in Ordnung */
export function validateAssignment(input: {
  courseListId: string | null
  title: string
  releaseAt: Date | null
  dueAt: Date | null
}): string[] {
  const errors: string[] = []
  if (!input.courseListId) errors.push('Bitte eine Kursliste wählen.')
  if (!input.title.trim()) errors.push('Bitte einen Titel angeben.')
  else if (input.title.trim().length > 200)
    errors.push('Der Titel ist zu lang (höchstens 200 Zeichen).')
  if (!input.releaseAt) errors.push('Bitte die Freigabe (Datum und Uhrzeit) angeben.')
  if (!input.dueAt) errors.push('Bitte die Abgabefrist (Datum und Uhrzeit) angeben.')
  if (input.releaseAt && input.dueAt && input.dueAt <= input.releaseAt) {
    errors.push('Die Abgabefrist muss nach der Freigabe liegen.')
  }
  return errors
}

/** Phase einer Hausaufgabe für die Liste */
export type AssignmentPhase = 'planned' | 'running' | 'over'

export function assignmentPhase(releaseAt: string, dueAt: string, now: Date): AssignmentPhase {
  if (now < new Date(releaseAt)) return 'planned'
  return now <= new Date(dueAt) ? 'running' : 'over'
}

export type StudentRef = { id: string; name: string; active: boolean }
export type StudentAttempt = Attempt & { studentId: string }

/** Ergebnis einer Frage für ein Kind in der Tabelle */
export type QuestionCell =
  | { kind: 'none' }
  | { kind: 'open'; attempts: number; best: number | null }
  | { kind: 'closed'; attempts: number; best: number | null }

export type StudentRow = {
  student: StudentRef
  status: AssignmentStatus
  /** 0..1, null wenn nichts bearbeitet */
  score: number | null
  finishedAt: string | null
  cells: QuestionCell[]
}

/**
 * Übersicht einer Hausaufgabe je Kind. Kinder, die nicht mehr in der Liste stehen,
 * erscheinen nur, wenn sie etwas bearbeitet haben.
 */
export function assignmentOverview(
  types: string[],
  dueAt: string,
  students: readonly StudentRef[],
  attempts: readonly StudentAttempt[],
  now: Date,
): StudentRow[] {
  const byStudent = new Map<string, StudentAttempt[]>()
  for (const a of attempts) {
    const list = byStudent.get(a.studentId) ?? []
    list.push(a)
    byStudent.set(a.studentId, list)
  }
  return students
    .filter((s) => s.active || byStudent.has(s.id))
    .map((student) => {
      const own = byStudent.get(student.id) ?? []
      const best = bestByQuestion(own)
      const cells: QuestionCell[] = types.map((_, i) => {
        const q = own.filter((a) => a.questionIndex === i)
        if (q.length === 0) return { kind: 'none' }
        return {
          kind: q.some((a) => a.closed) ? 'closed' : 'open',
          attempts: q.length,
          best: best.get(i) ?? null,
        }
      })
      return {
        student,
        status: assignmentStatus(types, own, dueAt, now),
        score: own.length > 0 ? assignmentScore(types, own) : null,
        finishedAt: finishedAt(types, own),
        cells,
      }
    })
    .sort((a, b) => a.student.name.localeCompare(b.student.name, 'de'))
}

/** Kennzahlen für die Liste: erledigt (auch verspätet) von allen, ⌀ Ergebnis der Bearbeitenden */
export function overviewStats(rows: readonly StudentRow[]): {
  total: number
  finished: number
  started: number
  averageScore: number | null
} {
  const finished = rows.filter((r) => r.status === 'done' || r.status === 'late').length
  const scores = rows.map((r) => r.score).filter((s): s is number => s !== null)
  return {
    total: rows.length,
    finished,
    started: scores.length,
    averageScore: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null,
  }
}

/** Anzahl gewerteter Fragen (ohne Umfrage/Infofolie) */
export function gradedCount(types: readonly string[]): number {
  return types.filter(isGraded).length
}

/** Was sich an einer Hausaufgabe noch ändern lässt (KRUEMEL.md 4; Regeln auch in der Datenbank). */
export type AssignmentEditRules = {
  /** vor der Freigabe und ohne Bearbeitungen: Kursliste, Fragen, Mischen */
  everything: boolean
  /** Freigabe verschieben: solange niemand angefangen hat */
  release: boolean
}

export function assignmentEditRules(
  releaseAt: string,
  started: boolean,
  now: Date,
): AssignmentEditRules {
  const released = new Date(releaseAt) <= now
  return { everything: !released && !started, release: !started }
}
