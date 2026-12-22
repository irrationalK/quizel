/**
 * Schnittstelle zur Transportschicht (CLAUDE.md 3.2a).
 * Umsetzungen: lib/gameBackend.ts (Supabase) und lib/localBackend.ts (im Speicher).
 */
import type { PartialSettings } from './settings'
import type { GameSetup } from './teams'
import type {
  Distribution,
  GameMode,
  GameStatus,
  Leaderboard,
  PublicQuestion,
  RevealInfo,
  TeamHint,
} from './types'

export type GameRow = {
  id: string
  pin: string
  quizId: string | null
  quizTitle: string
  mode: GameMode
  settings: PartialSettings
  status: GameStatus
  currentIndex: number
  round: number
  questionCount: number
  publicQuestion: PublicQuestion | null
  reveal: RevealInfo | null
  distribution: Distribution | null
  leaderboard: Leaderboard | null
  phaseStartedAt: string | null
  phaseEndsAt: string | null
  createdAt: string
}

export type PlayerRow = {
  id: string
  gameId: string
  nickname: string
  avatar: string | null
  teamId: string | null
  score: number
  kicked: boolean
  joinedAt: string
}

export type TeamRow = {
  id: string
  gameId: string
  name: string
  /** Farbschlüssel aus den Design-Tokens, z. B. 'red-soft' */
  color: string | null
  /** Tier-Schlüssel, z. B. 'fox' */
  icon: string | null
  sort: number
  score: number
}

export type AnswerRow = {
  id: string
  playerId: string
  questionIndex: number
  round: number
  payload: unknown
  confidence: number | null
  responseMs: number | null
  correctness: number | null
  points: number | null
  feedback: string | null
  /** nicht abgeschickt: letzter Stand (Entwurf) beim Schließen übernommen */
  autoSubmitted: boolean
}

export type AnswerResult = {
  answerId: string
  correctness: number
  points: number
  feedback: string | null
}

export type PhaseChange = {
  status: GameStatus
  index: number
  round: number
  durationS: number | null
  fields?: {
    publicQuestion?: PublicQuestion | null
    reveal?: RevealInfo | null
    distribution?: Distribution | null
    leaderboard?: Leaderboard | null
  }
}

export type LobbyInfo = {
  gameId: string
  title: string
  mode: GameMode
  status: GameStatus
  nicknameMode: 'free' | 'generated' | 'roster'
  anonymity: 'off' | 'beamer' | 'full'
  joinable: boolean
  /** eigene Sitzung ist (noch, nicht entfernt) im Spiel */
  alreadyJoined: boolean
  /** eigene Sitzung wurde aus dem Spiel entfernt */
  kicked: boolean
  /** nur Teammodus */
  teamAssignment: 'choose' | 'random' | 'roster' | 'manual' | null
  /** Teams zur Auswahl (Teammodus) */
  teams: LobbyTeam[]
  /** Kürzel-Liste (Spitznamen-Modus 'roster') */
  codes: { code: string; taken: boolean }[]
}

export type LobbyTeam = Pick<TeamRow, 'id' | 'name' | 'color' | 'icon'>

/** Angaben beim Beitreten je nach Modus */
export type JoinOptions = {
  /** Kürzel aus der Liste (Spitzname = Kürzel) */
  code?: string | null
  /** gewähltes Team (Zuteilung 'choose') */
  teamId?: string | null
}

export type JoinResult = {
  playerId: string
  gameId: string
  nickname: string
  avatar: string | null
  teamId: string | null
  rejoined: boolean
}

export type Unsubscribe = () => void

/** Was der Host (Lehrkraft) braucht */
export interface HostBackend {
  /** setup: Modus, Teams bzw. Kürzel-Liste (Standard: Einzelmodus) */
  createGame(
    quizId: string,
    settings: PartialSettings,
    setup?: GameSetup,
  ): Promise<{ gameId: string; pin: string }>
  getGame(gameId: string): Promise<GameRow>
  /** Teams des Spiels, nach Reihenfolge */
  listTeams(gameId: string): Promise<TeamRow[]>
  updateSettings(gameId: string, settings: PartialSettings): Promise<void>
  /** Spieler entfernen (kann nicht wieder beitreten) */
  kickPlayer(gameId: string, playerId: string): Promise<void>
  /** Spieler umbenennen (2–20 Zeichen, eindeutig im Spiel) */
  renamePlayer(gameId: string, playerId: string, nickname: string): Promise<void>
  /** Namen der Kursliste (nur für Spiele mit Kursliste) */
  listRosterCodes(gameId: string): Promise<string[]>
  /**
   * Spiel mit Kursliste: einem Spieler einen anderen Namen der Liste geben.
   * Ist er schon vergeben, tauschen die beiden (swappedWith = ID des Tauschpartners).
   */
  assignRosterName(
    gameId: string,
    playerId: string,
    code: string,
  ): Promise<{ swappedWith: string | null }>
  /** Spieler einem Team zuordnen (null = ohne Team) */
  setPlayerTeam(gameId: string, playerId: string, teamId: string | null): Promise<void>
  /** Lobby: alle Spieler (bzw. nur die ohne Team) zufällig und gleichmäßig auf die Teams verteilen */
  shuffleTeams(gameId: string, onlyUnassigned?: boolean): Promise<void>
  listPlayers(gameId: string): Promise<PlayerRow[]>
  listAnswers(gameId: string, index: number, round: number): Promise<AnswerRow[]>
  startPhase(gameId: string, change: PhaseChange): Promise<GameRow>
  applyResults(gameId: string, results: AnswerResult[]): Promise<void>
  /** Teamrunde: Verteilung aus Runde 1 je Team speichern (vor dem Start von Runde 2) */
  saveTeamHints(
    gameId: string,
    index: number,
    hints: { teamId: string; hint: TeamHint }[],
  ): Promise<void>
  /**
   * Entwürfe aller, die nicht abgeschickt haben, als Antwort übernehmen (Schließen der Frage).
   * `responseMs` = Zeitende. Gibt die Anzahl übernommener Entwürfe zurück.
   */
  promoteDrafts(
    gameId: string,
    index: number,
    round: number,
    responseMs: number | null,
  ): Promise<number>
  subscribeGame(gameId: string, onChange: (game: GameRow) => void): Unsubscribe
  /** meldet neue/geänderte Spieler bzw. Antworten (Inhalt wird neu abgefragt) */
  subscribePlayers(gameId: string, onChange: () => void): Unsubscribe
  subscribeAnswers(gameId: string, onChange: () => void): Unsubscribe
}

/** Was ein SuS-Gerät braucht */
export interface PlayerBackend {
  lookupGame(pin: string): Promise<LobbyInfo | null>
  joinGame(pin: string, nickname: string | null, options?: JoinOptions): Promise<JoinResult>
  /** Teams des eigenen Spiels (nur als aktive Spielerin/aktiver Spieler) */
  listTeams(gameId: string): Promise<TeamRow[]>
  getGame(gameId: string): Promise<GameRow>
  getMyPlayer(gameId: string): Promise<PlayerRow | null>
  getMyAnswers(gameId: string): Promise<AnswerRow[]>
  submitAnswer(
    gameId: string,
    index: number,
    round: number,
    payload: unknown,
    confidence?: number | null,
  ): Promise<{ answerId: string; responseMs: number }>
  /** Sicherheitsabfrage nachtragen (1 sicher, 2 unsicher, 3 geraten), solange die Frage läuft */
  setConfidence(gameId: string, index: number, round: number, confidence: number): Promise<void>
  /** Teamrunde: Verteilung aus Runde 1 im eigenen Team (null ohne Team bzw. noch nicht da) */
  getMyTeamHint(gameId: string, index: number): Promise<TeamHint | null>
  /** Angefangenen, nicht abgeschickten Stand speichern (wird beim Schließen gewertet) */
  saveDraft(gameId: string, index: number, round: number, payload: unknown): Promise<void>
  /** eigener Entwurf (Neuladen mitten in der Frage); null, wenn keiner da ist */
  getMyDraft(gameId: string, index: number, round: number): Promise<unknown>
  subscribeGame(gameId: string, onChange: (game: GameRow) => void): Unsubscribe
}

/** Fehler mit Schlüssel aus den RPCs (z. B. 'nickname_taken') */
export const NICKNAME_MIN = 2
export const NICKNAME_MAX = 20

/** Spitzname bereinigen (Leerzeichen zusammenfassen) und prüfen; null = ungültig */
export function cleanNickname(name: string): string | null {
  const clean = name.replace(/\s+/g, ' ').trim()
  return clean.length >= NICKNAME_MIN && clean.length <= NICKNAME_MAX ? clean : null
}

export class BackendError extends Error {
  readonly code: string
  constructor(code: string, message?: string) {
    super(message ?? errorMessage(code))
    this.code = code
  }
}

const MESSAGES: Record<string, string> = {
  not_authenticated: 'Anmeldung fehlgeschlagen. Bitte lade die Seite neu.',
  game_not_found: 'Zu dieser PIN gibt es kein laufendes Spiel.',
  game_started: 'Das Spiel hat schon begonnen – späte Beitritte sind ausgeschaltet.',
  kicked: 'Du wurdest aus diesem Spiel entfernt.',
  nickname_invalid: 'Der Name muss 2 bis 20 Zeichen lang sein.',
  nickname_blocked: 'Dieser Name ist nicht erlaubt. Bitte wähle einen anderen.',
  nickname_taken: 'Dieser Name ist schon vergeben.',
  code_invalid: 'Dieser Name steht nicht in der Liste.',
  code_taken: 'Dieser Name ist schon vergeben.',
  not_roster: 'Namen tauschen geht nur in Spielen mit Kursliste.',
  not_in_lobby: 'Teams verteilen geht nur vor dem Start.',
  player_not_found: 'Diese Person ist nicht mehr im Spiel.',
  team_invalid: 'Bitte wähle ein Team.',
  not_in_game: 'Du bist nicht in diesem Spiel.',
  question_closed: 'Die Frage ist schon geschlossen.',
  wrong_question: 'Diese Frage ist nicht mehr aktuell.',
  time_up: 'Die Zeit ist abgelaufen.',
  already_answered: 'Du hast schon geantwortet.',
  joined_late: 'Du bist ab der nächsten Frage dabei.',
  confidence_invalid: 'Ungültige Angabe zur Sicherheit.',
  answer_not_found: 'Zu dieser Frage gibt es keine Antwort von dir.',
  payload_invalid: 'Die Antwort ist ungültig.',
  forbidden: 'Keine Berechtigung.',
  quiz_not_found: 'Das Quiz wurde nicht gefunden.',
  mode_invalid: 'Unbekannter Spielmodus.',
  teams_invalid: 'Die Teams sind ungültig (2 bis 8 Teams mit Namen).',
  roster_invalid: 'Die Kürzel-Liste ist ungültig (doppelte oder zu lange Kürzel).',
  roster_empty: 'Die Kürzel-Liste ist leer.',
  roster_not_allowed: 'Bei vollständiger Anonymität gibt es keine Kürzel-Listen.',
  network: 'Keine Verbindung zum Server.',
}

export function errorMessage(code: string): string {
  return MESSAGES[code] ?? 'Das hat nicht geklappt. Bitte noch einmal versuchen.'
}
