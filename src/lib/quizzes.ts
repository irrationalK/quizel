/** Quizze der Lehrkraft lesen und speichern (Tabelle quizzes, nur für die Besitzerin lesbar). */
import { parseQuestions, type Question, type QuizContent } from '../core/quizSchema'
import { settingsSchema, type PartialSettings } from '../core/settings'
import { BackendError } from '../core/backend'
import { requireSupabase } from './supabase'

export type QuizSummary = {
  id: string
  title: string
  description: string | null
  tags: string[]
  questionCount: number
  updatedAt: string
  /** Ordner; null = direkt in der Bibliothek */
  folderId: string | null
}

export type StoredQuiz = QuizContent & { id: string; updatedAt: string; folderId?: string | null }

type DbError = { message?: string; code?: string; details?: string | null; hint?: string | null }

/** Fehlermeldung mit Details aus Supabase, damit Probleme nachvollziehbar sind */
function fail(message: string, error?: DbError | null): never {
  const details = error
    ? [error.code, error.message, error.details, error.hint].filter(Boolean).join(' – ')
    : ''
  throw new BackendError('unknown', details ? `${message} (Details: ${details})` : message)
}

export async function listQuizzes(): Promise<QuizSummary[]> {
  const { data, error } = await requireSupabase()
    .from('quizzes')
    .select('id, title, description, tags, questions, updated_at, folder_id')
    .order('updated_at', { ascending: false })
  if (error) fail('Die Quizze konnten nicht geladen werden.', error)
  return (data ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    tags: r.tags ?? [],
    questionCount: Array.isArray(r.questions) ? r.questions.length : 0,
    updatedAt: r.updated_at,
    folderId: r.folder_id ?? null,
  }))
}

export async function getQuiz(id: string): Promise<StoredQuiz> {
  const { data, error } = await requireSupabase().from('quizzes').select('*').eq('id', id).single()
  if (error || !data) fail('Das Quiz wurde nicht gefunden.', error)
  const questions = parseQuestions(data.questions ?? [])
  if (!questions.ok) {
    fail(`Das Quiz hat noch Fehler – bitte im Editor korrigieren:\n${questions.errors.join('\n')}`)
  }
  const settings = settingsSchema.safeParse(data.settings ?? {})
  return {
    id: data.id,
    title: data.title,
    description: data.description ?? undefined,
    tags: data.tags ?? [],
    settings: settings.success ? settings.data : {},
    questions: questions.value,
    updatedAt: data.updated_at,
    folderId: data.folder_id ?? null,
  }
}

/** Legt ein Quiz an – optional direkt in einem Ordner. */
export async function createQuiz(
  quiz: QuizContent,
  folderId: string | null = null,
): Promise<string> {
  const { data, error } = await requireSupabase()
    .from('quizzes')
    .insert({
      title: quiz.title,
      description: quiz.description ?? null,
      tags: quiz.tags,
      settings: quiz.settings,
      questions: quiz.questions,
      folder_id: folderId,
    })
    .select('id')
    .single()
  if (error || !data) fail('Das Quiz konnte nicht gespeichert werden.', error)
  return data.id
}

export async function deleteQuiz(id: string): Promise<void> {
  const { error } = await requireSupabase().from('quizzes').delete().eq('id', id)
  if (error) fail('Das Quiz konnte nicht gelöscht werden.', error)
}

/** Entwurf für den Editor: Fragen ungeprüft (der Editor zeigt Fehler selbst an). */
export type QuizDraft = {
  id: string
  title: string
  description: string
  tags: string[]
  settings: PartialSettings
  questions: Question[]
  updatedAt: string
  folderId: string | null
}

export async function getQuizDraft(id: string): Promise<QuizDraft> {
  const { data, error } = await requireSupabase().from('quizzes').select('*').eq('id', id).single()
  if (error || !data) fail('Das Quiz wurde nicht gefunden.', error)
  const settings = settingsSchema.safeParse(data.settings ?? {})
  const raw: unknown[] = Array.isArray(data.questions) ? data.questions : []
  return {
    id: data.id,
    title: data.title ?? '',
    description: data.description ?? '',
    tags: data.tags ?? [],
    settings: settings.success ? settings.data : {},
    questions: raw.filter(
      (q): q is Question => typeof q === 'object' && q !== null && !Array.isArray(q),
    ),
    updatedAt: data.updated_at,
    folderId: data.folder_id ?? null,
  }
}

/** Speichert den Stand aus dem Editor (auch unvollständige Fragen). Gibt updated_at zurück. */
export async function updateQuiz(
  id: string,
  quiz: Omit<QuizDraft, 'id' | 'updatedAt' | 'folderId'>,
): Promise<string> {
  const { data, error } = await requireSupabase()
    .from('quizzes')
    .update({
      title: quiz.title.trim() || 'Ohne Titel',
      description: quiz.description.trim() || null,
      tags: quiz.tags,
      settings: quiz.settings,
      questions: quiz.questions,
    })
    .eq('id', id)
    .select('updated_at')
    .single()
  if (error || !data) fail('Das Quiz konnte nicht gespeichert werden.', error)
  return data.updated_at
}
