/**
 * Teams und Team-Listen (CLAUDE.md 6.4): Format, Prüfung und Aufbau des Team-Setups für create_game.
 * Team-Listen enthalten nur Kürzel, keine Klarnamen.
 */
import { z } from 'zod'
import {
  ANIMAL_COLORS,
  ANIMAL_KEYS,
  MAX_TEAMS,
  defaultTeams,
  type AnimalColor,
  type AnimalKey,
} from './animals'
import { resolveSettings, type GameSettings, type PartialSettings } from './settings'

export const MIN_TEAMS = 2
export const MAX_TEAMS_PER_GAME = MAX_TEAMS
export const TEAM_NAME_MAX = 30
export const CODE_MAX = 20
/** Kürzel pro Liste insgesamt (größere Kurse passen locker hinein) */
export const CODES_MAX = 120

export type TeamSpec = {
  name: string
  color: AnimalColor
  icon: AnimalKey
  /** Kürzel – nur bei Zuteilung nach Liste */
  members?: string[]
}

export type TeamPreset = {
  id: string
  name: string
  teams: Required<TeamSpec>[]
  updatedAt: string
}

/** Was create_game zusätzlich zu den Einstellungen braucht */
export type GameSetup =
  | { mode: 'single'; codes?: string[] }
  /** codes: Namen der Kursliste; bei Zuteilung nach Team-Liste stehen die Kürzel in den Teams */
  | { mode: 'team'; teams: TeamSpec[]; codes?: string[] }

/** Namen aus einer Kursliste? (Team-Listen bringen ihre Kürzel selbst mit) */
export function usesCourseList(mode: 'single' | 'team', settings: PartialSettings): boolean {
  const s = resolveSettings(settings)
  return s.nicknameMode === 'roster' && !(mode === 'team' && s.teamAssignment === 'roster')
}

/** Leerzeichen zusammenfassen wie private.clean_name in der Datenbank */
export const cleanText = (s: string) => s.replace(/\s+/g, ' ').trim()

/** Kürzel aus Freitext: getrennt durch Komma, Semikolon oder Zeilenumbruch */
export function parseCodes(text: string): string[] {
  return text
    .split(/[,;\n\r\t]+/)
    .map(cleanText)
    .filter(Boolean)
}

export const formatCodes = (codes: readonly string[]) => codes.join(', ')

const teamSchema = z.object({
  name: z.string(),
  color: z.enum(ANIMAL_COLORS as [AnimalColor, ...AnimalColor[]]),
  icon: z.enum(ANIMAL_KEYS as [AnimalKey, ...AnimalKey[]]),
  members: z.array(z.string()).optional(),
})

/** Gespeicherte Teams einer Liste lesen; fehlerhafte Einträge werden aufgefüllt bzw. ignoriert. */
export function readPresetTeams(raw: unknown): Required<TeamSpec>[] {
  if (!Array.isArray(raw)) return []
  return raw.flatMap((t, i) => {
    const r = teamSchema.safeParse(t)
    if (!r.success) {
      const fallback = defaultTeam(i)
      const name = typeof t?.name === 'string' ? t.name : fallback.name
      const members = Array.isArray(t?.members)
        ? t.members.filter((m: unknown) => typeof m === 'string')
        : []
      return [{ ...fallback, name, members }]
    }
    return [{ ...r.data, members: r.data.members ?? [] }]
  })
}

const DEFAULT_ORDER = defaultTeams(MAX_TEAMS)

/** Standard-Team Nr. i (0-basiert, CLAUDE.md 5.4) */
export function defaultTeam(i: number): Required<TeamSpec> {
  return { ...DEFAULT_ORDER[i % DEFAULT_ORDER.length], members: [] }
}

/** Teamliste auf n Teams bringen: vorhandene behalten, fehlende mit freien Standard-Teams auffüllen */
export function resizeTeams<T extends TeamSpec>(teams: T[], n: number): (T | Required<TeamSpec>)[] {
  const count = Math.max(MIN_TEAMS, Math.min(MAX_TEAMS, n))
  const next: (T | Required<TeamSpec>)[] = teams.slice(0, count)
  while (next.length < count) {
    const free = DEFAULT_ORDER.findIndex(
      (d) => !next.some((t) => t.icon === d.icon || cleanText(t.name) === d.name),
    )
    next.push(defaultTeam(free >= 0 ? free : next.length))
  }
  return next
}

/**
 * Teams prüfen. Gibt verständliche Fehler zurück (leer = in Ordnung).
 * withMembers: Kürzel sind Pflicht (Zuteilung nach Liste bzw. Team-Liste speichern).
 */
export function validateTeams(teams: readonly TeamSpec[], withMembers: boolean): string[] {
  const errors: string[] = []
  if (teams.length < MIN_TEAMS || teams.length > MAX_TEAMS) {
    errors.push(`Es braucht ${MIN_TEAMS} bis ${MAX_TEAMS} Teams.`)
  }
  const names = new Map<string, number>()
  const codes = new Map<string, number>()
  let total = 0
  teams.forEach((t, i) => {
    const label = `Team ${i + 1}`
    const name = cleanText(t.name)
    if (!name) errors.push(`${label}: Der Name fehlt.`)
    else if (name.length > TEAM_NAME_MAX)
      errors.push(`${label}: Der Name ist zu lang (höchstens ${TEAM_NAME_MAX} Zeichen).`)
    else if (names.has(name.toLowerCase()))
      errors.push(`${label}: „${name}“ gibt es schon (Team ${names.get(name.toLowerCase())! + 1}).`)
    else names.set(name.toLowerCase(), i)

    for (const raw of t.members ?? []) {
      const code = cleanText(raw)
      total++
      if (code.length > CODE_MAX) {
        errors.push(`${label}: Das Kürzel „${code}“ ist zu lang (höchstens ${CODE_MAX} Zeichen).`)
      } else if (codes.has(code.toLowerCase())) {
        const other = codes.get(code.toLowerCase())!
        errors.push(
          other === i
            ? `${label}: Das Kürzel „${code}“ steht doppelt in der Liste.`
            : `${label}: Das Kürzel „${code}“ steht schon bei Team ${other + 1}.`,
        )
      } else codes.set(code.toLowerCase(), i)
    }
    if (withMembers && (t.members ?? []).length === 0) {
      errors.push(`${label}: Es fehlen Kürzel.`)
    }
  })
  if (total > CODES_MAX) errors.push(`Höchstens ${CODES_MAX} Kürzel pro Liste.`)
  return errors
}

/** Name einer Team-Liste prüfen */
export function validatePresetName(name: string): string | null {
  const n = cleanText(name)
  if (!n) return 'Bitte gib der Liste einen Namen.'
  if (n.length > 100) return 'Der Name ist zu lang (höchstens 100 Zeichen).'
  return null
}

/** Alle Kürzel einer Liste (für Einzelspiele mit Kürzel-Liste), alphabetisch */
export function presetCodes(teams: readonly TeamSpec[]): string[] {
  return [...new Set(teams.flatMap((t) => (t.members ?? []).map(cleanText)).filter(Boolean))].sort(
    (a, b) => a.localeCompare(b, 'de'),
  )
}

/**
 * Team-Setup für create_game aus den Einstellungen bauen.
 * - Teammodus: Teams (bei Zuteilung nach Liste mit Kürzeln, sonst ohne)
 * - mit Kursliste (Einzel- oder Teammodus): alle Namen der Liste
 */
export function buildGameSetup(
  mode: 'single' | 'team',
  settings: GameSettings,
  teams: readonly TeamSpec[],
  /** Namen der Kursliste */
  codes: readonly string[] = [],
): GameSetup {
  const names = usesCourseList(mode, settings)
    ? {
        codes: [...new Set(codes.map(cleanText).filter(Boolean))].sort((a, b) =>
          a.localeCompare(b, 'de'),
        ),
      }
    : {}
  if (mode === 'team') {
    const roster = settings.teamAssignment === 'roster'
    return {
      mode,
      teams: teams.map((t) => ({
        name: cleanText(t.name),
        color: t.color,
        icon: t.icon,
        ...(roster ? { members: (t.members ?? []).map(cleanText).filter(Boolean) } : {}),
      })),
      ...names,
    }
  }
  return { mode, ...names }
}

/**
 * Einstellungen passend zum Modus: Bei Zuteilung nach Team-Liste ist der Name immer das Kürzel.
 */
export function settingsForMode(settings: GameSettings, mode: 'single' | 'team'): GameSettings {
  return mode === 'team' && settings.teamAssignment === 'roster'
    ? { ...settings, nicknameMode: 'roster' }
    : settings
}
