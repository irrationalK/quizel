import type { GameSettings } from './settings'
import type { Leaderboard, LeaderboardEntry } from './types'

export const DEFAULT_POINTS = 1000

type PointsInput = {
  basePoints: number
  correctness: number
  /** Antwortzeit (serverseitig gemessen) */
  responseMs: number | null
  /** Zeitlimit der Frage; null = ohne Zeitlimit */
  timeLimitMs: number | null
  /** Einsatz 1–3 bei confidence 'stake' */
  stake?: number | null
  settings: Pick<GameSettings, 'scoring' | 'speedPoints' | 'confidence'>
}

/** Punkte für eine Antwort (CLAUDE.md 6.2), auf ganze Zahlen gerundet. */
export function computePoints(input: PointsInput): number {
  const { basePoints, settings } = input
  if (!settings.scoring) return 0
  const correctness = clamp01(input.correctness)
  let points = basePoints * correctness

  if (settings.speedPoints && input.timeLimitMs && input.timeLimitMs > 0 && correctness > 0) {
    const share = clamp01((input.responseMs ?? input.timeLimitMs) / input.timeLimitMs)
    points *= 1 - 0.5 * share
  }

  if (settings.confidence === 'stake' && input.stake) {
    const stake = Math.min(3, Math.max(1, Math.round(input.stake)))
    if (correctness > 0) {
      points *= stake / 2
    } else {
      points = -basePoints * ((stake - 1) / 4)
    }
  }

  return Math.round(points) || 0
}

function clamp01(x: number): number {
  if (!Number.isFinite(x)) return 0
  return Math.min(1, Math.max(0, x))
}

type RankablePlayer = {
  id: string
  nickname: string
  avatar?: string | null
  score: number
  kicked?: boolean
}

/** Rangliste: gleiche Punktzahl = gleicher Platz (1, 2, 2, 4 …). */
export function buildLeaderboard(
  players: readonly RankablePlayer[],
  options: { showNames: boolean; topN?: number; final?: boolean },
): Leaderboard {
  const active = players
    .filter((p) => !p.kicked)
    .slice()
    .sort((a, b) => b.score - a.score || a.nickname.localeCompare(b.nickname, 'de'))

  const ranks: Record<string, number> = {}
  const entries: LeaderboardEntry[] = []
  let lastScore: number | null = null
  let lastRank = 0
  active.forEach((p, i) => {
    const rank = lastScore !== null && p.score === lastScore ? lastRank : i + 1
    lastScore = p.score
    lastRank = rank
    ranks[p.id] = rank
    entries.push({
      playerId: p.id,
      rank,
      nickname: options.showNames ? p.nickname : null,
      avatar: options.showNames ? (p.avatar ?? null) : null,
      score: p.score,
    })
  })

  return {
    top: options.showNames ? entries.slice(0, options.topN ?? 5) : [],
    ranks,
    playerCount: active.length,
    final: options.final ?? false,
  }
}
