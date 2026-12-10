/** Ordner der Quiz-Bibliothek (Tabelle quiz_folders, nur für die Besitzerin). */
import { BackendError } from '../core/backend'
import { MAX_FOLDER_DEPTH, type Folder } from '../core/folders'
import { requireSupabase } from './supabase'

type DbError = { message?: string; code?: string }

/** Verständliche Meldungen für die Regeln der Datenbank */
export function folderErrorMessage(error: DbError, fallback: string): string {
  const text = error.message ?? ''
  if (error.code === '23505' || text.includes('quiz_folders_unique_name')) {
    return 'Hier gibt es schon einen Ordner mit diesem Namen.'
  }
  if (text.includes('folder_cycle'))
    return 'Ein Ordner kann nicht in sich selbst verschoben werden.'
  if (text.includes('folder_depth')) {
    return `Ordner können höchstens ${MAX_FOLDER_DEPTH} Ebenen tief sein.`
  }
  if (text.includes('folder_not_found')) return 'Diesen Ordner gibt es nicht (mehr).'
  return text ? `${fallback} (${text})` : fallback
}

function fail(error: DbError, fallback: string): never {
  throw new BackendError('unknown', folderErrorMessage(error, fallback))
}

export async function listFolders(): Promise<Folder[]> {
  const { data, error } = await requireSupabase().from('quiz_folders').select('id, parent_id, name')
  if (error) fail(error, 'Die Ordner konnten nicht geladen werden.')
  return (data ?? []).map((r) => ({ id: r.id, parentId: r.parent_id, name: r.name }))
}

export async function createFolder(name: string, parentId: string | null): Promise<string> {
  const { data, error } = await requireSupabase()
    .from('quiz_folders')
    .insert({ name: name.trim(), parent_id: parentId })
    .select('id')
    .single()
  if (error || !data) fail(error ?? {}, 'Der Ordner konnte nicht angelegt werden.')
  return data.id
}

export async function renameFolder(id: string, name: string): Promise<void> {
  const { error } = await requireSupabase()
    .from('quiz_folders')
    .update({ name: name.trim() })
    .eq('id', id)
  if (error) fail(error, 'Der Ordner konnte nicht umbenannt werden.')
}

export async function moveFolder(id: string, parentId: string | null): Promise<void> {
  const { error } = await requireSupabase()
    .from('quiz_folders')
    .update({ parent_id: parentId })
    .eq('id', id)
  if (error) fail(error, 'Der Ordner konnte nicht verschoben werden.')
}

/** Löscht den Ordner; Quizze und Unterordner wandern eine Ebene nach oben (Datenbank). */
export async function deleteFolder(id: string): Promise<void> {
  const { error } = await requireSupabase().from('quiz_folders').delete().eq('id', id)
  if (error) fail(error, 'Der Ordner konnte nicht gelöscht werden.')
}

export async function moveQuiz(id: string, folderId: string | null): Promise<void> {
  const { error } = await requireSupabase()
    .from('quizzes')
    .update({ folder_id: folderId })
    .eq('id', id)
  if (error) fail(error, 'Das Quiz konnte nicht verschoben werden.')
}
