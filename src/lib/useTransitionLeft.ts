import { useEffect, useState } from 'react'
import { remainingMs } from '../core/clock'
import type { GameRow } from '../core/backend'
import { transitionEndsAt } from '../core/teamRound'

/** Teamrunde: verbleibende ms des Übergangs „Jetzt im Team!“ (Serverzeit), sonst 0 */
export function useTransitionLeft(
  game: Pick<GameRow, 'phaseStartedAt'> | null,
  offsetMs: number,
): number {
  const endsAt = game ? transitionEndsAt(game) : null
  const [, tick] = useState(0)
  const left = endsAt === null ? 0 : remainingMs(endsAt, offsetMs)
  useEffect(() => {
    if (left <= 0) return
    const t = setTimeout(() => tick((n) => n + 1), Math.min(left, 250))
    return () => clearTimeout(t)
  }, [left])
  return Math.max(0, left)
}
