import type { GameSettings } from './settings'
import type { Leaderboard, LeaderboardEntry, TeamLeaderboardEntry } from './types'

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
  teamId?: string | null
}

type RankableTeam = {
  id: string
  name: string
  color: string | null
  icon: string | null
  sort: number
}

/**
 * Teampunkte wie apply_results in der Datenbank: Durchschnitt (gerundet) oder Summe
 * der Punkte aller nicht entfernten Mitglieder; leeres Team = 0.
 */
export function teamScore(members: readonly number[], scoring: 'avg' | 'sum'): number {
  if (members.length === 0) return 0
  const sum = members.reduce((s, x) => s + x, 0)
  return scoring === 'sum' ? sum : Math.round(sum / members.length)
}

/** Team-Rangliste: alle Teams, gleiche Punktzahl = gleicher Platz. */
export function buildTeamBoard(
  teams: readonly RankableTeam[],
  players: readonly RankablePlayer[],
  scoring: 'avg' | 'sum',
): TeamLeaderboardEntry[] {
  const scored = teams.map((t) => {
    const members = players.filter((p) => !p.kicked && p.teamId === t.id).map((p) => p.score)
    return { team: t, score: teamScore(members, scoring), size: members.length }
  })
  scored.sort((a, b) => b.score - a.score || a.team.sort - b.team.sort)
  let lastScore: number | null = null
  let lastRank = 0
  return scored.map(({ team, score, size }, i) => {
    const rank = lastScore !== null && score === lastScore ? lastRank : i + 1
    lastScore = score
    lastRank = rank
    return {
      teamId: team.id,
      rank,
      name: team.name,
      color: team.color,
      icon: team.icon,
      score,
      size,
    }
  })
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
