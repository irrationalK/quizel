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

/**
 * Plätze für eine bereits sortierte Liste: gleiche Punktzahl = gleicher Platz, danach geht es
 * ohne Lücke weiter (1, 1, 2, 3 …).
 */
export function ranksOf(sortedScores: readonly number[]): number[] {
  const ranks: number[] = []
  sortedScores.forEach((score, i) => {
    ranks.push(i === 0 ? 1 : score === sortedScores[i - 1] ? ranks[i - 1] : ranks[i - 1] + 1)
  })
  return ranks
}

/** Plätze, die auf dem Podium stehen (bei Gleichstand stehen mehrere auf einer Stufe) */
export const PODIUM_PLACES = 3

/** Punkte vor der letzten Frage je Spieler-ID (für die Animation der Rangliste) */
export type PreviousScores = Record<string, number>

/** Team-Rangliste: alle Teams, gleiche Punktzahl = gleicher Platz. */
export function buildTeamBoard(
  teams: readonly RankableTeam[],
  players: readonly RankablePlayer[],
  scoring: 'avg' | 'sum',
  previous?: PreviousScores,
): TeamLeaderboardEntry[] {
  const active = players.filter((p) => !p.kicked)
  const scoreOf = (t: RankableTeam, prev: boolean) =>
    teamScore(
      active
        .filter((p) => p.teamId === t.id)
        .map((p) => (prev ? (previous?.[p.id] ?? p.score) : p.score)),
      scoring,
    )
  const rankTeams = (prev: boolean) => {
    const sorted = teams
      .map((team) => ({ team, score: scoreOf(team, prev) }))
      .sort((a, b) => b.score - a.score || a.team.sort - b.team.sort)
    const ranks = ranksOf(sorted.map((x) => x.score))
    return sorted.map((x, i) => ({ ...x, rank: ranks[i] }))
  }
  const before = previous ? new Map(rankTeams(true).map((x) => [x.team.id, x])) : null
  return rankTeams(false).map(({ team, score, rank }) => {
    const prev = before?.get(team.id)
    return {
      teamId: team.id,
      rank,
      name: team.name,
      color: team.color,
      icon: team.icon,
      score,
      size: active.filter((p) => p.teamId === team.id).length,
      ...(prev ? { previousScore: prev.score, previousRank: prev.rank } : {}),
    }
  })
}

/**
 * Rangliste: gleiche Punktzahl = gleicher Platz (1, 1, 2 …).
 * Am Ende (`final`) enthält die Top-Liste zusätzlich alle auf den Podiumsplätzen 1–3.
 * Mit `previous` enthält die Top-Liste zusätzlich alle, die vorher unter den ersten topN
 * waren (für die Animation: sie rutschen aus der Liste heraus).
 */
export function buildLeaderboard(
  players: readonly RankablePlayer[],
  options: { showNames: boolean; topN?: number; final?: boolean; previous?: PreviousScores },
): Leaderboard {
  const topN = options.topN ?? 5
  const previous = options.previous
  const byName = (a: RankablePlayer, b: RankablePlayer) =>
    a.nickname.localeCompare(b.nickname, 'de')
  const active = players.filter((p) => !p.kicked)
  const sorted = active.slice().sort((a, b) => b.score - a.score || byName(a, b))
  const rankList = ranksOf(sorted.map((p) => p.score))

  const prevOf = (p: RankablePlayer) => previous?.[p.id] ?? p.score
  const prevSorted = previous
    ? active.slice().sort((a, b) => prevOf(b) - prevOf(a) || byName(a, b))
    : []
  const prevRanks = ranksOf(prevSorted.map(prevOf))
  const prevInfo = new Map(prevSorted.map((p, i) => [p.id, { rank: prevRanks[i], pos: i }]))

  const ranks: Record<string, number> = {}
  const entries: LeaderboardEntry[] = []
  sorted.forEach((p, i) => {
    ranks[p.id] = rankList[i]
    const prev = prevInfo.get(p.id)
    const onPodium = options.final && rankList[i] <= PODIUM_PLACES
    if (!options.showNames || (i >= topN && !onPodium && !(prev && prev.pos < topN))) return
    entries.push({
      playerId: p.id,
      rank: rankList[i],
      nickname: p.nickname,
      avatar: p.avatar ?? null,
      score: p.score,
      ...(prev ? { previousScore: prevOf(p), previousRank: prev.rank } : {}),
    })
  })

  return {
    top: entries,
    ranks,
    playerCount: active.length,
    final: options.final ?? false,
  }
}
