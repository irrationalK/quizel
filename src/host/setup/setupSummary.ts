import { DEFAULT_SETTINGS, resolveSettings, type GameSettings } from '../../core/settings'

export const ANONYMITY_LABEL: Record<GameSettings['anonymity'], string> = {
  off: 'Namen zeigen',
  beamer: 'anonym am Beamer',
  full: 'vollständig anonym',
}

export const LEADERBOARD_LABEL: Record<GameSettings['showLeaderboard'], string> = {
  every: 'nach jeder Frage',
  end: 'am Ende',
  never: 'nie',
}

type MoreKey = 'showQuestionOnDevice' | 'shuffleOptions' | 'confidence' | 'allowLateJoin'
const MORE_KEYS: MoreKey[] = [
  'showQuestionOnDevice',
  'shuffleOptions',
  'confidence',
  'allowLateJoin',
]

/** Anzahl der „weiteren Einstellungen“, die vom Standard abweichen */
export function changedMoreSettings(value: GameSettings): number {
  const s = resolveSettings(value)
  return MORE_KEYS.filter((k) => s[k] !== DEFAULT_SETTINGS[k]).length
}

const ASSIGNMENT_LABEL: Record<GameSettings['teamAssignment'], string> = {
  choose: 'SuS wählen',
  random: 'zufällig',
  roster: 'nach Team-Liste',
  manual: 'in der Lobby verteilt',
}

type Input = {
  mode: 'single' | 'team'
  /** aufgelöste Einstellungen (settingsForMode + resolveSettings) */
  settings: GameSettings
  teamCount: number
  presetName?: string | null
  courseName?: string | null
  questionCount: number
}

export type SummaryRow = { label: string; value: string }

/** Zeilen der Zusammenfassung in „Spiel einrichten“ – und eine Kurzfassung fürs Handy */
export function setupSummary({
  mode,
  settings: s,
  teamCount,
  presetName,
  courseName,
  questionCount,
}: Input): { rows: SummaryRow[]; short: string } {
  const team = mode === 'team'
  const modeText = team
    ? s.teamAssignment === 'roster'
      ? `Teams ${ASSIGNMENT_LABEL.roster}`
      : `${teamCount} Teams, ${ASSIGNMENT_LABEL[s.teamAssignment]}`
    : 'Einzeln'

  let names: string
  if (team && s.teamAssignment === 'roster') names = `Kürzel aus ${presetName ?? '– Liste wählen'}`
  else if (s.anonymity === 'full' || s.nicknameMode === 'generated') names = 'Zufallsnamen'
  else if (s.nicknameMode === 'roster') names = `Kursliste ${courseName ?? '– noch wählen'}`
  else names = 'frei wählbar'

  const points = s.scoring
    ? [
        `Rangliste ${LEADERBOARD_LABEL[s.showLeaderboard]}`,
        s.speedPoints && 'Schnelligkeit zählt',
        team && (s.teamScoring === 'avg' ? 'Team: Durchschnitt' : 'Team: Summe'),
      ]
        .filter(Boolean)
        .join(', ')
    : 'aus'

  const rows: SummaryRow[] = [
    { label: 'Modus', value: modeText },
    { label: 'Namen', value: names },
    { label: 'Anzeige', value: ANONYMITY_LABEL[s.anonymity] },
    { label: 'Punkte', value: points },
  ]
  if (team && s.teamRound) rows.push({ label: 'Teamrunde', value: `an, ${s.teamRoundTime} s` })
  rows.push({ label: 'Zeit', value: `${s.defaultTimeLimit} s je Frage` })
  if (s.startIndex > 0 && s.startIndex < questionCount) {
    rows.push({ label: 'Start', value: `bei Frage ${s.startIndex + 1}` })
  }

  const short = [
    team ? 'Teams' : 'Einzeln',
    names,
    s.scoring ? 'Punkte' : 'ohne Punkte',
    `${s.defaultTimeLimit} s`,
  ].join(' · ')
  return { rows, short }
}
