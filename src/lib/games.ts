/** Spiele der Lehrkraft auflisten und beenden (Tabelle games, RLS: nur eigene). */
import { BackendError } from '../core/backend'
import type { GameStatus } from '../core/types'
import { requireSupabase } from './supabase'

export type RunningGame = {
  id: string
  pin: string
  quizTitle: string
  status: GameStatus
  currentIndex: number
  questionCount: number
  createdAt: string
}

export async function listRunningGames(): Promise<RunningGame[]> {
  const { data, error } = await requireSupabase()
    .from('games')
    .select('id, pin, quiz_title, status, current_index, question_count, created_at')
    .neq('status', 'finished')
    .order('created_at', { ascending: false })
  if (error) throw new BackendError('unknown', `Laufende Spiele: ${error.message}`)
  return (data ?? []).map((r) => ({
    id: r.id,
    pin: r.pin,
    quizTitle: r.quiz_title,
    status: r.status,
    currentIndex: r.current_index,
    questionCount: r.question_count,
    createdAt: r.created_at,
  }))
}

/** Spiel beenden – die PIN wird damit frei, SuS können nicht mehr beitreten. */
export async function endGame(id: string): Promise<void> {
  const { error } = await requireSupabase()
    .from('games')
    .update({ status: 'finished' })
    .eq('id', id)
  if (error) throw new BackendError('unknown', `Beenden fehlgeschlagen: ${error.message}`)
}
