import type { QuestionLogic } from '../questions/types'
import type {
  AnswerResult,
  AnswerRow,
  GameRow,
  HostBackend,
  PhaseChange,
  PlayerRow,
  TeamRow,
} from './backend'
import { nextPhase, skipPhase, timeLimitFor, type Phase } from './gameFlow'
import {
  buildLeaderboard,
  buildTeamBoard,
  computePoints,
  DEFAULT_POINTS,
  type PreviousScores,
} from './scoring'
import { resolveSettings, showNamesOnBeamer, type GameSettings } from './settings'
import type { BaseQuestion, Distribution, PublicQuestion, RevealInfo } from './types'

type LogicFor = (q: BaseQuestion) => QuestionLogic

/** Öffentlicher Teil einer Frage für games.public_question – OHNE Lösung. */
export function buildPublicQuestion(
  q: BaseQuestion,
  index: number,
  settings: GameSettings,
  logic: QuestionLogic,
): PublicQuestion {
  return {
    index,
    id: q.id,
    type: q.type,
    prompt: q.prompt,
    ...(q.media ? { media: q.media } : {}),
    tags: q.tags ?? [],
    timeLimit: timeLimitFor(q, settings, logic.hasAnswer),
    points: settings.scoring && logic.scored ? (q.points ?? DEFAULT_POINTS) : 0,
    data: logic.publicPart(q),
  }
}

/** Antwortverteilung (ohne Lösung). Ungültige Antworten werden nicht gezählt. */
export function buildDistribution(
  q: BaseQuestion,
  answers: readonly AnswerRow[],
  logic: QuestionLogic,
): Distribution {
  const data = logic.publicPart(q)
  const counts: Record<string, number> = {}
  let total = 0
  for (const a of answers) {
    const parsed = logic.answerSchema.safeParse(a.payload)
    total++
    if (!parsed.success) continue
    for (const key of logic.distributionKeys(parsed.data, data)) {
      counts[key] = (counts[key] ?? 0) + 1
    }
  }
  return { counts, total }
}

/** Prüft alle Antworten und berechnet Punkte (CLAUDE.md 6.2). */
export function gradeAnswers(
  q: BaseQuestion,
  answers: readonly AnswerRow[],
  settings: GameSettings,
  logic: QuestionLogic,
): AnswerResult[] {
  const basePoints = q.points ?? DEFAULT_POINTS
  const limit = timeLimitFor(q, settings, logic.hasAnswer)
  return answers.map((a) => {
    const parsed = logic.answerSchema.safeParse(a.payload)
    if (!parsed.success || !logic.scored) {
      return { answerId: a.id, correctness: 0, points: 0, feedback: null }
    }
    const result = logic.check(q, parsed.data)
    const points = computePoints({
      basePoints,
      correctness: result.correctness,
      responseMs: a.responseMs,
      timeLimitMs: limit ? limit * 1000 : null,
      stake: a.confidence,
      settings,
    })
    return {
      answerId: a.id,
      correctness: result.correctness,
      points,
      feedback: result.feedback ?? null,
    }
  })
}

export function buildReveal(
  q: BaseQuestion,
  index: number,
  answers: readonly AnswerRow[],
  results: readonly AnswerResult[],
  logic: QuestionLogic,
): RevealInfo {
  const fullyCorrect = results.filter((r) => r.correctness >= 1).length
  return {
    index,
    solution: logic.solution(q),
    distribution: buildDistribution(q, answers, logic),
    correctShare: logic.scored ? (answers.length ? fullyCorrect / answers.length : 0) : null,
    ...(q.explanation ? { explanation: q.explanation } : {}),
  }
}

export function leaderboardFor(
  players: readonly PlayerRow[],
  settings: GameSettings,
  final: boolean,
  questions?: readonly BaseQuestion[],
  logicFor?: LogicFor,
  teams?: readonly TeamRow[],
  previous?: PreviousScores,
) {
  const board = buildLeaderboard(players, {
    showNames: showNamesOnBeamer(settings),
    final,
    previous,
  })
  if (teams && teams.length > 0) {
    board.teams = buildTeamBoard(teams, players, settings.teamScoring, previous)
  }
  if (final && questions && logicFor) {
    board.questionTags = questions.map((q) => (logicFor(q).scored ? (q.tags ?? []) : null))
  }
  return board
}

/**
 * Punktestand vor der aktuellen Frage: Gesamtpunkte minus Punkte dieser Frage (alle Runden).
 * Wie apply_results nie negativ. Ausnahme ohne genaue Rückrechnung: Wer durch einen Einsatz
 * bei 0 gelandet ist, erscheint vorher mit dem verlorenen Betrag.
 */
export function previousScores(
  players: readonly PlayerRow[],
  answers: readonly AnswerRow[],
): PreviousScores {
  const gained: Record<string, number> = {}
  for (const a of answers) gained[a.playerId] = (gained[a.playerId] ?? 0) + (a.points ?? 0)
  return Object.fromEntries(players.map((p) => [p.id, Math.max(0, p.score - (gained[p.id] ?? 0))]))
}

type HostContext = {
  backend: HostBackend
  game: GameRow
  questions: readonly BaseQuestion[]
  logicFor: LogicFor
}

/** Führt einen Phasenwechsel aus: berechnet alle Daten und schreibt sie über das Backend. */
export async function goToPhase(ctx: HostContext, target: Phase): Promise<GameRow> {
  const { backend, game, questions, logicFor } = ctx
  const settings = resolveSettings(game.settings)
  const q = questions[target.index]
  const change: PhaseChange = { ...target, durationS: null, fields: {} }

  switch (target.status) {
    case 'question': {
      const logic = logicFor(q)
      change.durationS = timeLimitFor(q, settings, logic.hasAnswer)
      change.fields = {
        publicQuestion: buildPublicQuestion(q, target.index, settings, logic),
        reveal: null,
        distribution: null,
      }
      break
    }
    case 'closed': {
      const answers = await backend.listAnswers(game.id, target.index, target.round)
      change.fields = { distribution: buildDistribution(q, answers, logicFor(q)) }
      break
    }
    case 'reveal': {
      const logic = logicFor(q)
      const answers = await backend.listAnswers(game.id, target.index, target.round)
      const results = gradeAnswers(q, answers, settings, logic)
      if (results.length) await backend.applyResults(game.id, results)
      change.fields = { reveal: buildReveal(q, target.index, answers, results, logic) }
      break
    }
    case 'leaderboard': {
      const rounds = Array.from({ length: Math.max(1, game.round) }, (_, i) => i + 1)
      const [players, teams, answers] = await Promise.all([
        backend.listPlayers(game.id),
        teamsOf(backend, game),
        Promise.all(rounds.map((r) => backend.listAnswers(game.id, target.index, r))),
      ])
      const previous = previousScores(players, answers.flat())
      change.fields = {
        leaderboard: leaderboardFor(
          players,
          settings,
          false,
          undefined,
          undefined,
          teams,
          previous,
        ),
      }
      break
    }
    case 'finished': {
      const [players, teams] = await Promise.all([
        backend.listPlayers(game.id),
        teamsOf(backend, game),
      ])
      change.fields = {
        leaderboard: leaderboardFor(players, settings, true, questions, logicFor, teams),
      }
      break
    }
    case 'lobby':
      break
  }
  return backend.startPhase(game.id, change)
}

function teamsOf(backend: HostBackend, game: GameRow): Promise<TeamRow[]> {
  return game.mode === 'team' ? backend.listTeams(game.id) : Promise.resolve([])
}

function phaseOf(game: GameRow): Phase {
  return { status: game.status, index: game.currentIndex, round: game.round }
}

/** „Weiter“ (Leertaste) */
export function advance(ctx: HostContext): Promise<GameRow> {
  const settings = resolveSettings(ctx.game.settings)
  return goToPhase(ctx, nextPhase(phaseOf(ctx.game), { ...ctx, settings }))
}

/** „Überspringen“ */
export function skip(ctx: HostContext): Promise<GameRow> {
  const settings = resolveSettings(ctx.game.settings)
  return goToPhase(ctx, skipPhase(phaseOf(ctx.game), { ...ctx, settings }))
}
