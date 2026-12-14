/** Kurslisten der Lehrkraft (Tabelle course_lists, nur für die Besitzerin lesbar). */
import { BackendError } from '../core/backend'
import type { CourseList } from '../core/courses'
import { cleanText } from '../core/teams'
import { requireSupabase } from './supabase'

type DbError = { message?: string; code?: string }

function fail(message: string, error?: DbError | null): never {
  const details = error ? [error.code, error.message].filter(Boolean).join(' – ') : ''
  throw new BackendError('unknown', details ? `${message} (Details: ${details})` : message)
}

type Row = { id: string; name: string; members: unknown; updated_at: string }

const COLUMNS = 'id, name, members, updated_at'

const toCourse = (r: Row): CourseList => ({
  id: r.id,
  name: r.name,
  members: Array.isArray(r.members) ? r.members.filter((m) => typeof m === 'string') : [],
  updatedAt: r.updated_at,
})

export async function listCourseLists(): Promise<CourseList[]> {
  const { data, error } = await requireSupabase().from('course_lists').select(COLUMNS).order('name')
  if (error) fail('Die Kurslisten konnten nicht geladen werden.', error)
  return (data ?? []).map(toCourse)
}

/** Neue Liste anlegen (ohne id) oder bestehende überschreiben */
export async function saveCourseList(list: {
  id?: string
  name: string
  members: readonly string[]
}): Promise<CourseList> {
  const values = {
    name: cleanText(list.name),
    members: list.members.map(cleanText).filter(Boolean),
  }
  const client = requireSupabase()
  const { data, error } = list.id
    ? await client.from('course_lists').update(values).eq('id', list.id).select(COLUMNS).single()
    : await client.from('course_lists').insert(values).select(COLUMNS).single()
  if (error || !data) fail('Die Kursliste konnte nicht gespeichert werden.', error)
  return toCourse(data)
}

export async function deleteCourseList(id: string): Promise<void> {
  const { error } = await requireSupabase().from('course_lists').delete().eq('id', id)
  if (error) fail('Die Kursliste konnte nicht gelöscht werden.', error)
}
