import { z } from 'zod'

/** Spiel-Einstellungen (CLAUDE.md 6.3) */
export type GameSettings = {
  scoring: boolean
  anonymity: 'off' | 'beamer' | 'full'
  speedPoints: boolean
  defaultTimeLimit: number
  showQuestionOnDevice: boolean
  showLeaderboard: 'every' | 'end' | 'never'
  allowRevote: boolean
  revoteScoring: 'last' | 'both'
  confidence: 'off' | 'ask' | 'stake'
  allowLateJoin: boolean
  nicknameMode: 'free' | 'generated' | 'roster'
  shuffleOptions: boolean
  teamAssignment: 'choose' | 'random' | 'roster' | 'manual'
  teamScoring: 'avg' | 'sum'
  /** Teamrunde (CLAUDE.md 6.6): erst allein, dann im Team; nur im Teammodus wirksam */
  teamRound: boolean
  /** Zeit für Runde 2 der Teamrunde in Sekunden */
  teamRoundTime: number
  /** Einstieg bei einer späteren Frage (Index, 0 = erste Frage); frühere Fragen gelten als nicht gespielt */
  startIndex: number
}

export const DEFAULT_SETTINGS: GameSettings = {
  scoring: true,
  anonymity: 'off',
  speedPoints: false,
  defaultTimeLimit: 30,
  showQuestionOnDevice: true,
  showLeaderboard: 'end',
  allowRevote: false,
  revoteScoring: 'last',
  confidence: 'off',
  allowLateJoin: true,
  nicknameMode: 'free',
  shuffleOptions: false,
  teamAssignment: 'choose',
  teamScoring: 'avg',
  teamRound: false,
  teamRoundTime: 45,
  startIndex: 0,
}

/** Teilweise Einstellungen, z. B. aus einer Quiz-Datei */
export const settingsSchema = z
  .object({
    scoring: z.boolean(),
    anonymity: z.enum(['off', 'beamer', 'full']),
    speedPoints: z.boolean(),
    defaultTimeLimit: z.number().int().min(5).max(600),
    showQuestionOnDevice: z.boolean(),
    showLeaderboard: z.enum(['every', 'end', 'never']),
    allowRevote: z.boolean(),
    revoteScoring: z.enum(['last', 'both']),
    confidence: z.enum(['off', 'ask', 'stake']),
    allowLateJoin: z.boolean(),
    nicknameMode: z.enum(['free', 'generated', 'roster']),
    shuffleOptions: z.boolean(),
    teamAssignment: z.enum(['choose', 'random', 'roster', 'manual']),
    teamScoring: z.enum(['avg', 'sum']),
    teamRound: z.boolean(),
    teamRoundTime: z.number().int().min(10).max(600),
    startIndex: z.number().int().min(0).max(999),
  })
  .partial()
  .strict()

export type PartialSettings = z.infer<typeof settingsSchema>

/**
 * Vervollständigt Einstellungen und löst Abhängigkeiten auf (CLAUDE.md 6.5):
 * - ohne Punkte: keine Schnelligkeit, kein Einsatz, keine Rangliste
 * - volle Anonymität: Zufallsnamen, keine Kürzel-Listen
 */
export function resolveSettings(partial: PartialSettings | undefined | null): GameSettings {
  const s: GameSettings = { ...DEFAULT_SETTINGS, ...(partial ?? {}) }
  if (!s.scoring) {
    s.speedPoints = false
    s.showLeaderboard = 'never'
    if (s.confidence === 'stake') s.confidence = 'off'
  }
  if (s.anonymity === 'full') {
    s.nicknameMode = 'generated'
    if (s.teamAssignment === 'roster') s.teamAssignment = 'choose'
  }
  // Teamrunde ersetzt die manuelle Neuabstimmung (6.6)
  if (s.teamRound) s.allowRevote = false
  // Mischen nur sinnvoll, wenn die Antworten auch am Gerät stehen
  if (!s.showQuestionOnDevice) s.shuffleOptions = false
  return s
}

/**
 * Anonymität wählen. Beim Wechsel auf „full“ gehen die Punkte standardmäßig aus (6.5).
 * Gibt die Wahl der Lehrkraft unaufgelöst zurück – Abhängigkeiten löst resolveSettings auf,
 * damit z. B. „Schnelligkeit“ nach Aus- und Einschalten der Punkte erhalten bleibt.
 */
export function settingsForAnonymity(
  current: GameSettings,
  anonymity: GameSettings['anonymity'],
): GameSettings {
  const next = { ...current, anonymity }
  if (anonymity === 'full' && current.anonymity !== 'full') next.scoring = false
  return next
}

/** Namen am Beamer zeigen? */
export function showNamesOnBeamer(s: GameSettings): boolean {
  return s.anonymity === 'off'
}
