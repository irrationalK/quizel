/**
 * Teamrunde (CLAUDE.md 6.6) – reine Funktionen: Verteilung je Team, Übergang, Runden-Vergleich.
 */
import type { QuestionLogic } from '../questions/types'
import type { AnswerRow, GameRow, PlayerRow } from './backend'
import { parseServerTimestamp } from './clock'
import { TEAM_TRANSITION_S } from './gameFlow'
import type { BaseQuestion, TeamHint } from './types'

/** Schlüssel einer Antwort unabhängig von der Reihenfolge der Objekt-Felder */
export function canonicalKey(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalKey).join(',')}]`
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalKey(v)}`).join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

/** Verteilung der Antworten aus Runde 1 eines Teams (ohne Lösung, ohne Namen) */
export function buildTeamHint(
  q: BaseQuestion,
  answers: readonly AnswerRow[],
  logic: QuestionLogic,
  members: number,
): TeamHint {
  const data = logic.publicPart(q)
  const valid: unknown[] = []
  for (const a of answers) {
    const parsed = logic.answerSchema.safeParse(a.payload)
    if (parsed.success) valid.push(parsed.data)
  }
  return {
    members,
    answered: answers.length,
    distinct: new Set(valid.map(canonicalKey)).size,
    ...(logic.teamHint ? logic.teamHint(valid, data) : {}),
  }
}

/**
 * Verteilung je Team: nur aktive Spieler mit Team. Spieler ohne Team spielen Runde 2 allein
 * und bekommen keine Verteilung.
 */
export function buildTeamHints(
  q: BaseQuestion,
  round1: readonly AnswerRow[],
  players: readonly PlayerRow[],
  logic: QuestionLogic,
): { teamId: string; hint: TeamHint }[] {
  const teamOf = new Map<string, string>()
  const members = new Map<string, number>()
  for (const p of players) {
    if (p.kicked || !p.teamId) continue
    teamOf.set(p.id, p.teamId)
    members.set(p.teamId, (members.get(p.teamId) ?? 0) + 1)
  }
  const byTeam = new Map<string, AnswerRow[]>()
  for (const a of round1) {
    const teamId = teamOf.get(a.playerId)
    if (!teamId) continue
    byTeam.set(teamId, [...(byTeam.get(teamId) ?? []), a])
  }
  return [...members.entries()].map(([teamId, n]) => ({
    teamId,
    hint: buildTeamHint(q, byTeam.get(teamId) ?? [], logic, n),
  }))
}

/** Läuft gerade der Übergang „Jetzt im Team!“ (erste Sekunden von Runde 2)? */
export function transitionEndsAt(game: Pick<GameRow, 'phaseStartedAt'>): number | null {
  if (!game.phaseStartedAt) return null
  return parseServerTimestamp(game.phaseStartedAt) + TEAM_TRANSITION_S * 1000
}

export function isTeamRound2(game: Pick<GameRow, 'status' | 'round' | 'publicQuestion'>): boolean {
  return game.status === 'question' && game.round === 2 && !!game.publicQuestion?.teamRound
}

/** Ist der Spieler erst nach dem Start von Runde 2 beigetreten (ab der nächsten Frage dabei)? */
export function joinedDuringRound2(
  game: Pick<GameRow, 'status' | 'round' | 'publicQuestion' | 'phaseStartedAt'>,
  player: Pick<PlayerRow, 'joinedAt'>,
): boolean {
  if (!isTeamRound2(game) || !game.phaseStartedAt) return false
  return parseServerTimestamp(player.joinedAt) > parseServerTimestamp(game.phaseStartedAt)
}
