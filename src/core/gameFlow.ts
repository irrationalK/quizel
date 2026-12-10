import type { QuestionLogic } from '../questions/types'
import type { GameSettings } from './settings'
import type { BaseQuestion, GameMode, GameStatus } from './types'

export type Phase = { status: GameStatus; index: number; round: number }

type FlowContext = {
  questions: readonly BaseQuestion[]
  settings: GameSettings
  logicFor(q: BaseQuestion): QuestionLogic
  /** Spielmodus (Teamrunde nur im Teammodus); Standard Einzelmodus */
  mode?: GameMode
}

/** Dauer des Übergangs „Jetzt im Team!“ vor Runde 2 der Teamrunde (Sekunden) */
export const TEAM_TRANSITION_S = 3

/**
 * Hat diese Frage eine Teamrunde (CLAUDE.md 6.6)? Nur im Teammodus, bei eingeschalteter
 * Teamrunde und bei Fragen mit richtiger Antwort (nicht bei Umfrage und Infofolie).
 */
export function hasTeamRound(
  logic: Pick<QuestionLogic, 'hasAnswer' | 'scored'>,
  settings: Pick<GameSettings, 'teamRound'>,
  mode: GameMode | undefined,
): boolean {
  return mode === 'team' && settings.teamRound && logic.hasAnswer && logic.scored
}

/**
 * Nächste Phase nach CLAUDE.md 6.1:
 * lobby → question → closed → reveal → (leaderboard) → question … → finished;
 * mit Teamrunde: question (Runde 1) → question (Runde 2) → closed …
 * Infofolien haben keinen Antwortteil. Nach der letzten Frage folgt direkt das Ende (Podium).
 */
export function nextPhase(current: Phase, ctx: FlowContext): Phase {
  const { questions, settings } = ctx
  const last = questions.length - 1
  const goTo = (index: number): Phase =>
    index > last
      ? { status: 'finished', index: last, round: 1 }
      : { status: 'question', index, round: 1 }

  switch (current.status) {
    case 'lobby':
      return goTo(0)
    case 'question': {
      const q = questions[current.index]
      if (!q || !ctx.logicFor(q).hasAnswer) return goTo(current.index + 1)
      // Teamrunde: nach Runde 1 (allein) automatisch Runde 2 (im Team)
      if (current.round === 1 && hasTeamRound(ctx.logicFor(q), settings, ctx.mode)) {
        return { ...current, round: 2 }
      }
      return { ...current, status: 'closed' }
    }
    case 'closed':
      return { ...current, status: 'reveal' }
    case 'reveal':
      if (current.index < last && settings.scoring && settings.showLeaderboard === 'every') {
        return { ...current, status: 'leaderboard' }
      }
      return goTo(current.index + 1)
    case 'leaderboard':
      return goTo(current.index + 1)
    case 'finished':
      return current
  }
}

/** Frage überspringen: ohne Auflösung zur nächsten Frage */
export function skipPhase(current: Phase, ctx: FlowContext): Phase {
  const last = ctx.questions.length - 1
  if (current.index >= last) return { status: 'finished', index: last, round: 1 }
  return { status: 'question', index: Math.max(0, current.index + 1), round: 1 }
}

/** Zeitlimit einer Frage in Sekunden (null = ohne Limit, z. B. Infofolie) */
export function timeLimitFor(
  q: BaseQuestion,
  settings: GameSettings,
  hasAnswer: boolean,
): number | null {
  if (!hasAnswer) return null
  return q.timeLimit ?? settings.defaultTimeLimit
}
