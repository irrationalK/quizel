/**
 * Lernkrümel für SuS: Schnittstelle zur Transportschicht (wie core/backend.ts in Quizel).
 * Umsetzungen: supabaseBackend.ts (echt) und localServer.ts (im Speicher, Tests/E2E).
 */
import type { AssignmentSettings, AttemptReveal } from '../core/kruemel'
import type { PublicQuestion } from '../core/types'

export type KruemelMe = { studentId: string; name: string; course: string }

export type MyAssignment = {
  id: string
  title: string
  note: string | null
  releaseAt: string
  dueAt: string
  questionCount: number
  startedAt: string | null
  finishedAt: string | null
  late: boolean
  /** 0..1, null wenn noch nichts bearbeitet */
  score: number | null
  closedCount: number
}

export type StudentAssignment = {
  id: string
  title: string
  note: string | null
  dueAt: string
  settings: AssignmentSettings
  questions: PublicQuestion[]
}

export type MyAttempt = {
  questionIndex: number
  attempt: number
  payload: unknown
  correctness: number | null
  feedback: string | null
  closed: boolean
  reveal: AttemptReveal | null
  late: boolean
  createdAt: string
}

export type CheckResult = {
  attempt: number
  correctness: number | null
  feedback: string | null
  closed: boolean
  late: boolean
  reveal: AttemptReveal | null
}

/** Fehlerschlüssel aus Datenbank bzw. Edge Function (z. B. 'question_closed') */
export class KruemelError extends Error {
  code: string
  constructor(code: string, message?: string) {
    super(message ?? code)
    this.code = code
  }
}

export interface KruemelBackend {
  /** angemeldetes Kind auf diesem Gerät, null = keine Karte eingelöst */
  me(): Promise<KruemelMe | null>
  /** Karte einlösen; null = Code ungültig (wirft KruemelError 'too_many_attempts') */
  redeem(code: string): Promise<KruemelMe | null>
  myAssignments(): Promise<MyAssignment[]>
  assignment(id: string): Promise<StudentAssignment>
  myAttempts(assignmentId: string): Promise<MyAttempt[]>
  /** angefangene Eingaben je Frage */
  myDrafts(assignmentId: string): Promise<Record<number, unknown>>
  saveDraft(assignmentId: string, questionIndex: number, payload: unknown): Promise<void>
  /** Antwort prüfen lassen (Edge Function kruemel-check) */
  check(assignmentId: string, questionIndex: number, payload: unknown): Promise<CheckResult>
}

/** Verständliche Meldungen zu Fehlerschlüsseln */
export function errorMessage(e: unknown): string {
  const code = e instanceof KruemelError ? e.code : null
  switch (code) {
    case 'too_many_attempts':
      return 'Zu viele falsche Codes. Warte eine Stunde und versuche es dann noch einmal.'
    case 'not_signed_in':
      return 'Du bist nicht mehr angemeldet. Scanne deine Lernkrümel-Karte noch einmal.'
    case 'question_closed':
      return 'Diese Frage ist schon abgeschlossen.'
    case 'answer_invalid':
      return 'Deine Antwort ist noch nicht vollständig.'
    case 'assignment_not_found':
      return 'Diese Hausaufgabe gibt es nicht (mehr).'
    default:
      return 'Das hat nicht geklappt. Prüfe deine Internetverbindung und versuche es noch einmal.'
  }
}
