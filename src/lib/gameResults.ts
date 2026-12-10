/** Vergangene Spiele und Daten für die Auswertung (nur eigene Spiele, RLS). */
import type { AnswerRow, GameRow, PlayerRow, TeamRow } from '../core/backend'
import { BackendError } from '../core/backend'
import { parseQuestions } from '../core/quizSchema'
import type { BaseQuestion, GameMode, GameStatus } from '../core/types'
import type { PartialSettings } from '../core/settings'
import { mapAnswer, mapGame, mapPlayer, mapTeam } from './gameBackend'
import { requireSupabase } from './supabase'

export type PastGame = {
  id: string
  quizTitle: string
  mode: GameMode
  status: GameStatus
  settings: PartialSettings
  questionCount: number
  players: number
  createdAt: string
  expiresAt: string
}

export async function listGames(): Promise<PastGame[]> {
  const { data, error } = await requireSupabase()
    .from('games')
    // Fremdschlüssel ausdrücklich nennen: answer_drafts verbindet games und players ein
    // zweites Mal, sonst meldet PostgREST „more than one relationship was found“
    .select(
      'id, quiz_title, mode, status, settings, question_count, created_at, expires_at, players!players_game_id_fkey(count)',
    )
    .order('created_at', { ascending: false })
  if (error) throw new BackendError('unknown', `Spiele: ${error.message}`)
  return (data ?? []).map((r) => ({
    id: r.id,
    quizTitle: r.quiz_title,
    mode: r.mode,
    status: r.status,
    settings: r.settings ?? {},
    questionCount: r.question_count,
    players: (r.players as { count: number }[] | null)?.[0]?.count ?? 0,
    createdAt: r.created_at,
    expiresAt: r.expires_at,
  }))
}

/** Spiel samt Spielern und Antworten löschen (sonst automatisch nach 14 Tagen). */
export async function deleteGame(id: string): Promise<void> {
  const { error } = await requireSupabase().from('games').delete().eq('id', id)
  if (error) throw new BackendError('unknown', `Löschen fehlgeschlagen: ${error.message}`)
}

/** Fragen, wie sie gespielt wurden (Schnappschuss); null, falls keiner vorliegt. */
export async function getGameQuestions(gameId: string): Promise<BaseQuestion[] | null> {
  const { data, error } = await requireSupabase()
    .from('game_questions')
    .select('questions')
    .eq('game_id', gameId)
    .maybeSingle()
  if (error || !data) return null
  const parsed = parseQuestions(data.questions ?? [])
  if (!parsed.ok) {
    throw new BackendError(
      'unknown',
      `Die Fragen dieses Spiels sind fehlerhaft:\n${parsed.errors.join('\n')}`,
    )
  }
  return parsed.value
}

export type GameResultData = {
  game: GameRow
  expiresAt: string
  questions: BaseQuestion[]
  players: PlayerRow[]
  teams: TeamRow[]
  answers: AnswerRow[]
}

export async function loadGameResults(gameId: string): Promise<GameResultData> {
  const supabase = requireSupabase()
  const [game, players, teams, answers, questions] = await Promise.all([
    supabase.from('games').select('*').eq('id', gameId).maybeSingle(),
    supabase.from('players').select('*').eq('game_id', gameId),
    supabase.from('teams').select('*').eq('game_id', gameId).order('sort'),
    supabase.from('answers').select('*').eq('game_id', gameId),
    getGameQuestions(gameId),
  ])
  for (const r of [game, players, teams, answers]) {
    if (r.error) throw new BackendError('unknown', `Auswertung: ${r.error.message}`)
  }
  if (!game.data) throw new BackendError('unknown', 'Dieses Spiel gibt es nicht (mehr).')
  if (!questions) {
    throw new BackendError('unknown', 'Für dieses Spiel sind keine Fragen gespeichert.')
  }
  return {
    game: mapGame(game.data),
    expiresAt: game.data.expires_at,
    questions,
    players: (players.data ?? []).map(mapPlayer),
    teams: (teams.data ?? []).map(mapTeam),
    answers: (answers.data ?? []).map(mapAnswer),
  }
}
