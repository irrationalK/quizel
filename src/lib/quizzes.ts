/** Quizze der Lehrkraft lesen und speichern (Tabelle quizzes, nur für die Besitzerin lesbar). */
import { parseQuestions, type QuizContent } from '../core/quizSchema'
import { settingsSchema } from '../core/settings'
import { BackendError } from '../core/backend'
import { requireSupabase } from './supabase'

export type QuizSummary = {
  id: string
  title: string
  description: string | null
  tags: string[]
  questionCount: number
  updatedAt: string
}

export type StoredQuiz = QuizContent & { id: string; updatedAt: string }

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
    .select('id, title, description, tags, questions, updated_at')
    .order('updated_at', { ascending: false })
  if (error) fail('Die Quizze konnten nicht geladen werden.', error)
  return (data ?? []).map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    tags: r.tags ?? [],
    questionCount: Array.isArray(r.questions) ? r.questions.length : 0,
    updatedAt: r.updated_at,
  }))
}

export async function getQuiz(id: string): Promise<StoredQuiz> {
  const { data, error } = await requireSupabase().from('quizzes').select('*').eq('id', id).single()
  if (error || !data) fail('Das Quiz wurde nicht gefunden.', error)
  const questions = parseQuestions(data.questions ?? [])
  if (!questions.ok) fail(`Das gespeicherte Quiz ist fehlerhaft:\n${questions.errors.join('\n')}`)
  const settings = settingsSchema.safeParse(data.settings ?? {})
  return {
    id: data.id,
    title: data.title,
    description: data.description ?? undefined,
    tags: data.tags ?? [],
    settings: settings.success ? settings.data : {},
    questions: questions.value,
    updatedAt: data.updated_at,
  }
}

export async function createQuiz(quiz: QuizContent): Promise<string> {
  const { data, error } = await requireSupabase()
    .from('quizzes')
    .insert({
      title: quiz.title,
      description: quiz.description ?? null,
      tags: quiz.tags,
      settings: quiz.settings,
      questions: quiz.questions,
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
