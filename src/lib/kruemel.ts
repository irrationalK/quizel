/**
 * Lernkrümel im Lehrkraft-Bereich: Karten der Kinder und Hausaufgaben (KRUEMEL.md 3, 4, 8).
 * Alle Tabellen sind per RLS nur für die Besitzerin lesbar.
 */
import { BackendError } from '../core/backend'
import {
  assignmentOverview,
  assignmentSnapshot,
  type AssignmentSettings,
  type DetailAttempt,
  type YearAssignment,
  type YearProgress,
  type StudentRef,
  type StudentRow,
} from '../core/kruemel'
import type { BaseQuestion } from '../core/types'
import { getLogicFor } from '../questions/logicRegistry'
import { requireSupabase } from './supabase'

type DbError = { message?: string; code?: string }

const MESSAGES: Record<string, string> = {
  forbidden: 'Keine Berechtigung.',
  dates_invalid: 'Die Abgabefrist muss nach der Freigabe liegen.',
  questions_invalid: 'Das Quiz enthält keine gültigen Fragen.',
  assignment_started: 'Die Freigabe lässt sich nicht mehr ändern – es hat schon jemand angefangen.',
  assignment_released:
    'Nach der Freigabe lassen sich nur noch Titel, Hinweis und Frist ändern (die Freigabe nur, solange niemand angefangen hat).',
  title_invalid: 'Bitte einen Titel angeben (höchstens 200 Zeichen).',
}

function fail(message: string, error?: DbError | null): never {
  const known = error?.message && MESSAGES[error.message]
  if (known) throw new BackendError('unknown', known)
  const details = error ? [error.code, error.message].filter(Boolean).join(' – ') : ''
  throw new BackendError('unknown', details ? `${message} (Details: ${details})` : message)
}

// ---------------------------------------------------------------------------
// Karten
// ---------------------------------------------------------------------------

export type KruemelStudent = {
  id: string
  name: string
  cardCode: string
  cardIssuedAt: string
  active: boolean
  devices: number
}

type StudentRpcRow = {
  id: string
  name: string
  card_code: string
  card_issued_at: string
  active: boolean
  devices: number
}

/** Kinder aus der Kursliste übernehmen (fehlende Karten werden erzeugt) und laden. */
export async function syncStudents(courseListId: string): Promise<KruemelStudent[]> {
  const { data, error } = await requireSupabase().rpc('kruemel_sync_students', {
    p_course_list_id: courseListId,
  })
  if (error) fail('Die Lernkrümel-Karten konnten nicht geladen werden.', error)
  return ((data ?? []) as StudentRpcRow[]).map((r) => ({
    id: r.id,
    name: r.name,
    cardCode: r.card_code,
    cardIssuedAt: r.card_issued_at,
    active: r.active,
    devices: r.devices,
  }))
}

/** Gibt es zu dieser Kursliste schon Lernkrümel-Karten? */
export async function countStudents(courseListId: string): Promise<number> {
  const { count, error } = await requireSupabase()
    .from('kruemel_students')
    .select('id', { count: 'exact', head: true })
    .eq('course_list_id', courseListId)
  if (error) fail('Die Lernkrümel-Karten konnten nicht gezählt werden.', error)
  return count ?? 0
}

/** Neue Karte: neuer Code, alle Geräte des Kindes werden abgemeldet. */
export async function newCard(studentId: string): Promise<string> {
  const { data, error } = await requireSupabase().rpc('kruemel_new_card', {
    p_student_id: studentId,
  })
  if (error || typeof data !== 'string') fail('Die neue Karte konnte nicht erstellt werden.', error)
  return data
}

// ---------------------------------------------------------------------------
// Hausaufgaben
// ---------------------------------------------------------------------------

export type AssignmentInput = {
  quizId: string
  courseListId: string
  title: string
  note: string
  releaseAt: Date
  dueAt: Date
  settings: AssignmentSettings
  questions: readonly BaseQuestion[]
}

export async function createAssignment(input: AssignmentInput): Promise<string> {
  const client = requireSupabase()
  // Kinder der Kursliste anlegen, damit die Übersicht alle zeigt (auch ohne gedruckte Karten)
  await syncStudents(input.courseListId)
  const snapshot = assignmentSnapshot(input.questions, getLogicFor)
  const { data, error } = await client.rpc('create_assignment', {
    p_quiz_id: input.quizId,
    p_course_list_id: input.courseListId,
    p_title: input.title.trim(),
    p_note: input.note.trim() || null,
    p_settings: input.settings,
    p_questions: snapshot.questions,
    p_public_questions: snapshot.publicQuestions,
    p_release_at: input.releaseAt.toISOString(),
    p_due_at: input.dueAt.toISOString(),
  })
  if (error || typeof data !== 'string')
    fail('Die Hausaufgabe konnte nicht angelegt werden.', error)
  return data
}

export type AssignmentSummary = {
  id: string
  title: string
  courseListId: string
  courseName: string
  releaseAt: string
  dueAt: string
  questionCount: number
  /** Kinder im Kurs (aktiv) */
  students: number
  finished: number
  late: number
  started: number
  /** ⌀ Ergebnis (0..1) der Kinder, die angefangen haben */
  averageScore: number | null
}

type AssignmentRow = {
  id: string
  title: string
  note: string | null
  course_list_id: string
  quiz_id: string | null
  release_at: string
  due_at: string
  question_count: number
  settings: Partial<AssignmentSettings> | null
  course_lists: { name: string } | null
}

const ASSIGNMENT_COLUMNS =
  'id, title, note, course_list_id, quiz_id, release_at, due_at, question_count, settings, course_lists(name)'

export async function listAssignments(): Promise<AssignmentSummary[]> {
  const client = requireSupabase()
  const [assignments, progress, students] = await Promise.all([
    client.from('assignments').select(ASSIGNMENT_COLUMNS).order('due_at', { ascending: false }),
    client.from('assignment_progress').select('assignment_id, finished_at, late, score'),
    client.from('kruemel_students').select('course_list_id').eq('active', true),
  ])
  if (assignments.error) fail('Die Hausaufgaben konnten nicht geladen werden.', assignments.error)
  if (progress.error) fail('Die Hausaufgaben konnten nicht geladen werden.', progress.error)
  if (students.error) fail('Die Hausaufgaben konnten nicht geladen werden.', students.error)

  const perCourse = new Map<string, number>()
  for (const s of students.data ?? []) {
    perCourse.set(s.course_list_id, (perCourse.get(s.course_list_id) ?? 0) + 1)
  }
  type P = { assignment_id: string; finished_at: string | null; late: boolean; score: number }
  const perAssignment = new Map<string, P[]>()
  for (const p of (progress.data ?? []) as P[]) {
    const list = perAssignment.get(p.assignment_id) ?? []
    list.push(p)
    perAssignment.set(p.assignment_id, list)
  }
  return ((assignments.data ?? []) as unknown as AssignmentRow[]).map((a) => {
    const rows = perAssignment.get(a.id) ?? []
    const scores = rows.map((r) => Number(r.score))
    return {
      id: a.id,
      title: a.title,
      courseListId: a.course_list_id,
      courseName: a.course_lists?.name ?? '–',
      releaseAt: a.release_at,
      dueAt: a.due_at,
      questionCount: a.question_count,
      students: perCourse.get(a.course_list_id) ?? 0,
      finished: rows.filter((r) => r.finished_at).length,
      late: rows.filter((r) => r.finished_at && r.late).length,
      started: rows.length,
      averageScore: scores.length ? scores.reduce((x, y) => x + y, 0) / scores.length : null,
    }
  })
}

export type AssignmentDetail = {
  id: string
  title: string
  note: string | null
  quizId: string | null
  courseListId: string
  courseName: string
  releaseAt: string
  dueAt: string
  settings: AssignmentSettings
  questions: BaseQuestion[]
  rows: StudentRow[]
  /** alle Versuche mit Antwort und Rückmeldung (Statistik je Frage) */
  attempts: DetailAttempt[]
  /** hat schon jemand etwas abgegeben? (dann ist die Freigabe fest) */
  started: boolean
}

export async function getAssignment(id: string, now = new Date()): Promise<AssignmentDetail> {
  const client = requireSupabase()
  const { data, error } = await client
    .from('assignments')
    .select(ASSIGNMENT_COLUMNS)
    .eq('id', id)
    .single()
  if (error || !data) fail('Die Hausaufgabe wurde nicht gefunden.', error)
  const a = data as unknown as AssignmentRow

  const [questions, students, attempts, progress] = await Promise.all([
    client.from('assignment_questions').select('questions').eq('assignment_id', id).single(),
    client
      .from('kruemel_students')
      .select('id, name, active')
      .eq('course_list_id', a.course_list_id),
    client
      .from('assignment_attempts')
      .select(
        'student_id, question_index, attempt, payload, correctness, feedback, closed, created_at',
      )
      .eq('assignment_id', id),
    client
      .from('assignment_progress')
      .select('student_id', { count: 'exact', head: true })
      .eq('assignment_id', id),
  ])
  if (questions.error) fail('Die Fragen konnten nicht geladen werden.', questions.error)
  if (students.error) fail('Die Kinder konnten nicht geladen werden.', students.error)
  if (attempts.error) fail('Die Ergebnisse konnten nicht geladen werden.', attempts.error)
  if (progress.error) fail('Die Ergebnisse konnten nicht geladen werden.', progress.error)

  const qs = (questions.data?.questions ?? []) as BaseQuestion[]
  type AttemptRow = {
    student_id: string
    question_index: number
    attempt: number
    payload: unknown
    correctness: number | string | null
    feedback: string | null
    closed: boolean
    created_at: string
  }
  const studentAttempts: DetailAttempt[] = ((attempts.data ?? []) as AttemptRow[]).map((t) => ({
    studentId: t.student_id,
    questionIndex: t.question_index,
    attempt: t.attempt,
    payload: t.payload,
    correctness: t.correctness === null ? null : Number(t.correctness),
    feedback: t.feedback,
    closed: t.closed,
    createdAt: t.created_at,
  }))
  return {
    id: a.id,
    title: a.title,
    note: a.note,
    quizId: a.quiz_id,
    courseListId: a.course_list_id,
    courseName: a.course_lists?.name ?? '–',
    releaseAt: a.release_at,
    dueAt: a.due_at,
    settings: { shuffleOptions: a.settings?.shuffleOptions !== false },
    questions: qs,
    rows: assignmentOverview(
      qs.map((q) => q.type),
      a.due_at,
      (students.data ?? []) as StudentRef[],
      studentAttempts,
      now,
    ),
    attempts: studentAttempts,
    started: (progress.count ?? 0) > 0,
  }
}

export type AssignmentUpdate = {
  id: string
  title: string
  note: string
  releaseAt: Date
  dueAt: Date
  /** nur vor der Freigabe; weglassen = bleibt */
  courseListId?: string
  settings?: AssignmentSettings
  /** nur vor der Freigabe: Fragen neu aus dem Quiz übernehmen */
  questions?: readonly BaseQuestion[]
}

/** Hausaufgabe bearbeiten (Regeln prüft die Datenbank, KRUEMEL.md 4). */
export async function updateAssignment(input: AssignmentUpdate): Promise<void> {
  const client = requireSupabase()
  if (input.courseListId) await syncStudents(input.courseListId)
  const snapshot = input.questions ? assignmentSnapshot(input.questions, getLogicFor) : null
  const { error } = await client.rpc('update_assignment', {
    p_id: input.id,
    p_title: input.title.trim(),
    p_note: input.note.trim() || null,
    p_release_at: input.releaseAt.toISOString(),
    p_due_at: input.dueAt.toISOString(),
    p_course_list_id: input.courseListId ?? null,
    p_settings: input.settings ?? null,
    p_questions: snapshot?.questions ?? null,
    p_public_questions: snapshot?.publicQuestions ?? null,
  })
  if (error) fail('Die Hausaufgabe konnte nicht gespeichert werden.', error)
}

export async function deleteAssignment(id: string): Promise<void> {
  const { error } = await requireSupabase().from('assignments').delete().eq('id', id)
  if (error) fail('Die Hausaufgabe konnte nicht gelöscht werden.', error)
}

export type CourseYear = {
  courseListId: string
  courseName: string
  /** freigegebene Hausaufgaben, nach Frist sortiert */
  assignments: YearAssignment[]
  students: StudentRef[]
  progress: YearProgress[]
}

const PAGE = 1000

/** Jahresübersicht eines Kurses (#/host/hausaufgaben/kurs/:courseListId) */
export async function getCourseYear(courseListId: string, now = new Date()): Promise<CourseYear> {
  const client = requireSupabase()
  const [course, assignments, students] = await Promise.all([
    client.from('course_lists').select('id, name').eq('id', courseListId).single(),
    client
      .from('assignments')
      .select('id, title, release_at, due_at')
      .eq('course_list_id', courseListId)
      .lte('release_at', now.toISOString())
      .order('due_at', { ascending: true }),
    client
      .from('kruemel_students')
      .select('id, name, active')
      .eq('course_list_id', courseListId)
      .order('name'),
  ])
  if (course.error || !course.data) fail('Die Kursliste wurde nicht gefunden.', course.error)
  if (assignments.error) fail('Die Hausaufgaben konnten nicht geladen werden.', assignments.error)
  if (students.error) fail('Die Kinder konnten nicht geladen werden.', students.error)

  type A = { id: string; title: string; release_at: string; due_at: string }
  const list = (assignments.data ?? []) as A[]
  const ids = list.map((a) => a.id)
  type P = {
    assignment_id: string
    student_id: string
    finished_at: string | null
    late: boolean
    score: number | string
  }
  const progress: P[] = []
  // seitenweise (Supabase liefert höchstens 1000 Zeilen je Abfrage)
  for (let from = 0; ids.length > 0; from += PAGE) {
    const { data, error } = await client
      .from('assignment_progress')
      .select('assignment_id, student_id, finished_at, late, score')
      .in('assignment_id', ids)
      .order('assignment_id')
      .order('student_id')
      .range(from, from + PAGE - 1)
    if (error) fail('Die Ergebnisse konnten nicht geladen werden.', error)
    progress.push(...((data ?? []) as P[]))
    if ((data ?? []).length < PAGE) break
  }
  return {
    courseListId,
    courseName: (course.data as { name: string }).name,
    assignments: list.map((a) => ({
      id: a.id,
      title: a.title,
      releaseAt: a.release_at,
      dueAt: a.due_at,
    })),
    students: (students.data ?? []) as StudentRef[],
    progress: progress.map((p) => ({
      assignmentId: p.assignment_id,
      studentId: p.student_id,
      finishedAt: p.finished_at,
      late: p.late,
      score: Number(p.score),
    })),
  }
}
