/**
 * Lernkrümel über Supabase. Eigener Client mit eigenem Speicherplatz für die Sitzung, damit eine
 * Lehrkraft im selben Browser angemeldet bleiben kann (Lernkrümel-Sitzungen sind anonym).
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { AssignmentSettings, AttemptReveal } from '../core/kruemel'
import type { PublicQuestion } from '../core/types'
import {
  KruemelError,
  type CheckResult,
  type KruemelBackend,
  type KruemelMe,
  type MyAssignment,
  type MyAttempt,
} from './backend'

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()

let client: SupabaseClient | null = null

function db(): SupabaseClient {
  if (!url || !anonKey) throw new KruemelError('not_configured', 'Supabase ist nicht konfiguriert.')
  client ??= createClient(url, anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'kruemel-auth' },
  })
  return client
}

type DbError = { message?: string } | null

function raise(error: DbError): never {
  throw new KruemelError(error?.message ?? 'unknown')
}

type MeRow = { student_id: string; name: string; course: string }
const toMe = (r: MeRow): KruemelMe => ({ studentId: r.student_id, name: r.name, course: r.course })

async function hasSession(): Promise<boolean> {
  const { data } = await db().auth.getSession()
  return Boolean(data.session)
}

export function createSupabaseKruemelBackend(): KruemelBackend {
  return {
    async me() {
      if (!(await hasSession())) return null
      const { data, error } = await db().rpc('kruemel_me')
      if (error) raise(error)
      return data ? toMe(data as MeRow) : null
    },

    async redeem(code) {
      if (!(await hasSession())) {
        const { error } = await db().auth.signInAnonymously()
        if (error) raise(error)
      }
      const { data, error } = await db().rpc('kruemel_redeem_card', { p_code: code })
      if (error) raise(error)
      const r = data as { ok: boolean; student_id?: string; name?: string; course?: string }
      if (!r?.ok) return null
      return { studentId: r.student_id!, name: r.name!, course: r.course ?? '' }
    },

    async myAssignments() {
      const { data, error } = await db().rpc('kruemel_my_assignments')
      if (error) raise(error)
      type Row = {
        id: string
        title: string
        note: string | null
        release_at: string
        due_at: string
        question_count: number
        started_at: string | null
        finished_at: string | null
        late: boolean
        score: number | string | null
        closed_count: number
      }
      return ((data ?? []) as Row[]).map((r): MyAssignment => ({
        id: r.id,
        title: r.title,
        note: r.note,
        releaseAt: r.release_at,
        dueAt: r.due_at,
        questionCount: r.question_count,
        startedAt: r.started_at,
        finishedAt: r.finished_at,
        late: r.late,
        score: r.started_at && r.score !== null ? Number(r.score) : null,
        closedCount: r.closed_count,
      }))
    },

    async assignment(id) {
      const { data, error } = await db()
        .from('assignments')
        .select('id, title, note, due_at, settings, public_questions')
        .eq('id', id)
        .maybeSingle()
      if (error) raise(error)
      if (!data) throw new KruemelError('assignment_not_found')
      const settings = (data.settings ?? {}) as Partial<AssignmentSettings>
      return {
        id: data.id,
        title: data.title,
        note: data.note,
        dueAt: data.due_at,
        settings: { shuffleOptions: settings.shuffleOptions !== false },
        questions: data.public_questions as PublicQuestion[],
      }
    },

    async myAttempts(assignmentId) {
      const { data, error } = await db()
        .from('assignment_attempts')
        .select(
          'question_index, attempt, payload, correctness, feedback, closed, reveal, late, created_at',
        )
        .eq('assignment_id', assignmentId)
        .order('question_index')
        .order('attempt')
      if (error) raise(error)
      type Row = {
        question_index: number
        attempt: number
        payload: unknown
        correctness: number | string | null
        feedback: string | null
        closed: boolean
        reveal: AttemptReveal | null
        late: boolean
        created_at: string
      }
      return ((data ?? []) as Row[]).map((r): MyAttempt => ({
        questionIndex: r.question_index,
        attempt: r.attempt,
        payload: r.payload,
        correctness: r.correctness === null ? null : Number(r.correctness),
        feedback: r.feedback,
        closed: r.closed,
        reveal: r.reveal,
        late: r.late,
        createdAt: r.created_at,
      }))
    },

    async myDrafts(assignmentId) {
      const { data, error } = await db()
        .from('assignment_drafts')
        .select('question_index, payload')
        .eq('assignment_id', assignmentId)
      if (error) raise(error)
      return Object.fromEntries(
        ((data ?? []) as { question_index: number; payload: unknown }[]).map((d) => [
          d.question_index,
          d.payload,
        ]),
      )
    },

    async saveDraft(assignmentId, questionIndex, payload) {
      const { error } = await db().rpc('kruemel_save_draft', {
        p_assignment_id: assignmentId,
        p_question_index: questionIndex,
        p_payload: payload,
      })
      if (error) raise(error)
    },

    async check(assignmentId, questionIndex, payload) {
      const { data, error } = await db().functions.invoke('kruemel-check', {
        body: { assignmentId, questionIndex, payload },
      })
      if (error) {
        // Fehlerschlüssel aus der Antwort der Funktion lesen
        const res = (error as { context?: Response }).context
        const body = res
          ? ((await res.json().catch(() => null)) as { error?: string } | null)
          : null
        throw new KruemelError(body?.error ?? 'unknown')
      }
      return data as CheckResult
    },
  }
}
