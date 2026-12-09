/** Team-Listen der Lehrkraft (Tabelle team_presets, nur für die Besitzerin lesbar). */
import { BackendError } from '../core/backend'
import { cleanText, readPresetTeams, type TeamPreset, type TeamSpec } from '../core/teams'
import { requireSupabase } from './supabase'

type DbError = { message?: string; code?: string }

function fail(message: string, error?: DbError | null): never {
  const details = error ? [error.code, error.message].filter(Boolean).join(' – ') : ''
  throw new BackendError('unknown', details ? `${message} (Details: ${details})` : message)
}

type Row = { id: string; name: string; teams: unknown; updated_at: string }

const toPreset = (r: Row): TeamPreset => ({
  id: r.id,
  name: r.name,
  teams: readPresetTeams(r.teams),
  updatedAt: r.updated_at,
})

const toDb = (teams: readonly TeamSpec[]) =>
  teams.map((t) => ({
    name: cleanText(t.name),
    color: t.color,
    icon: t.icon,
    members: (t.members ?? []).map(cleanText).filter(Boolean),
  }))

export async function listTeamPresets(): Promise<TeamPreset[]> {
  const { data, error } = await requireSupabase()
    .from('team_presets')
    .select('id, name, teams, updated_at')
    .order('name')
  if (error) fail('Die Team-Listen konnten nicht geladen werden.', error)
  return (data ?? []).map(toPreset)
}

/** Neue Liste anlegen (ohne id) oder bestehende überschreiben */
export async function saveTeamPreset(preset: {
  id?: string
  name: string
  teams: readonly TeamSpec[]
}): Promise<TeamPreset> {
  const values = { name: cleanText(preset.name), teams: toDb(preset.teams) }
  const client = requireSupabase()
  const { data, error } = preset.id
    ? await client
        .from('team_presets')
        .update(values)
        .eq('id', preset.id)
        .select('id, name, teams, updated_at')
        .single()
    : await client
        .from('team_presets')
        .insert(values)
        .select('id, name, teams, updated_at')
        .single()
  if (error || !data) fail('Die Team-Liste konnte nicht gespeichert werden.', error)
  return toPreset(data)
}

export async function deleteTeamPreset(id: string): Promise<void> {
  const { error } = await requireSupabase().from('team_presets').delete().eq('id', id)
  if (error) fail('Die Team-Liste konnte nicht gelöscht werden.', error)
}
