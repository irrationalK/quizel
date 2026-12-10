import type { GameRow } from './backend'
import type { GameStatus } from './types'

const STATUS_RANK: Record<GameStatus, number> = {
  lobby: 0,
  question: 1,
  closed: 2,
  reveal: 3,
  leaderboard: 4,
  finished: 5,
}

/**
 * true, wenn `next` ein älterer Spielstand ist als `current`.
 * Realtime-Meldungen und Nachladen können sich überholen; ein verspäteter alter
 * Stand darf die Ansicht nicht zurückspringen lassen. Maßgeblich ist der
 * Phasenbeginn (Serverzeit, von start_phase gesetzt), bei Gleichstand der Ablauf.
 */
export function isOlderGame(next: GameRow, current: GameRow | null): boolean {
  if (!current || current.id !== next.id) return false
  const a = next.phaseStartedAt ? Date.parse(next.phaseStartedAt) : -Infinity
  const b = current.phaseStartedAt ? Date.parse(current.phaseStartedAt) : -Infinity
  if (a !== b) return a < b
  // Spielende kommt immer zuletzt (es trägt Runde 1, auch nach Runde 2 einer Teamrunde)
  if (next.status === 'finished' || current.status === 'finished') {
    return STATUS_RANK[next.status] < STATUS_RANK[current.status]
  }
  if (next.currentIndex !== current.currentIndex) return next.currentIndex < current.currentIndex
  if (next.round !== current.round) return next.round < current.round
  return STATUS_RANK[next.status] < STATUS_RANK[current.status]
}
