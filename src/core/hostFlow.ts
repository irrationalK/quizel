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
import {
  endPhase,
  hasTeamRound,
  nextPhase,
  playedRange,
  skipPhase,
  TEAM_TRANSITION_S,
  timeLimitFor,
  type Phase,
} from './gameFlow'
import {
  buildLeaderboard,
  buildTeamBoard,
  computePoints,
  DEFAULT_POINTS,
  type PreviousScores,
} from './scoring'
import { resolveSettings, showNamesOnBeamer, type GameSettings } from './settings'
import { buildTeamHints } from './teamRound'
import type { BaseQuestion, Distribution, PublicQuestion, RevealInfo } from './types'

type LogicFor = (q: BaseQuestion) => QuestionLogic

/** Öffentlicher Teil einer Frage für games.public_question – OHNE Lösung. */
export function buildPublicQuestion(
  q: BaseQuestion,
  index: number,
  settings: GameSettings,
  logic: QuestionLogic,
  teamRound?: { round: number },
): PublicQuestion {
  return {
    index,
    id: q.id,
    type: q.type,
    prompt: q.prompt,
    ...(q.media ? { media: q.media } : {}),
    tags: q.tags ?? [],
    timeLimit:
      teamRound?.round === 2 ? settings.teamRoundTime : timeLimitFor(q, settings, logic.hasAnswer),
    points: settings.scoring && logic.scored ? (q.points ?? DEFAULT_POINTS) : 0,
    data: logic.publicPart(q),
    ...(teamRound ? { teamRound: true } : {}),
  }
}

/** Wie wird eine Runde gewertet? (Teamrunde: Runde 1 ohne Punkte, Runde 2 mit eigener Zeit) */
export type GradeOptions = {
  /** false = nur prüfen (correctness, Rückmeldung), keine Punkte */
  points?: boolean
  /** Zeitlimit für die Schnelligkeit in Sekunden (Standard: Zeit der Frage) */
  timeLimitS?: number | null
  /** so viel von der gemessenen Antwortzeit abziehen (Übergang vor Runde 2) */
  responseOffsetMs?: number
}

/** Wertung einer Runde nach CLAUDE.md 6.6 */
export function gradeOptionsFor(
  round: number,
  teamRound: boolean,
  settings: GameSettings,
): GradeOptions {
  if (!teamRound) return {}
  if (round === 1) return { points: false }
  return { timeLimitS: settings.teamRoundTime, responseOffsetMs: TEAM_TRANSITION_S * 1000 }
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
  options: GradeOptions = {},
): AnswerResult[] {
  const basePoints = q.points ?? DEFAULT_POINTS
  const limit =
    options.timeLimitS !== undefined
      ? options.timeLimitS
      : timeLimitFor(q, settings, logic.hasAnswer)
  const offset = options.responseOffsetMs ?? 0
  return answers.map((a) => {
    const parsed = logic.answerSchema.safeParse(a.payload)
    if (!parsed.success || !logic.scored) {
      return { answerId: a.id, correctness: 0, points: 0, feedback: null }
    }
    const result = logic.check(q, parsed.data)
    const points =
      options.points === false
        ? 0
        : computePoints({
            basePoints,
            correctness: result.correctness,
            responseMs: a.responseMs == null ? null : Math.max(0, a.responseMs - offset),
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
  round1?: { answers: readonly AnswerRow[]; results: readonly AnswerResult[] },
): RevealInfo {
  const share = (rs: readonly AnswerResult[], n: number) =>
    logic.scored ? (n ? rs.filter((r) => r.correctness >= 1).length / n : 0) : null
  return {
    index,
    solution: logic.solution(q),
    distribution: buildDistribution(q, answers, logic),
    correctShare: share(results, answers.length),
    ...(q.explanation ? { explanation: q.explanation } : {}),
    ...(round1
      ? {
          round1: {
            distribution: buildDistribution(q, round1.answers, logic),
            correctShare: share(round1.results, round1.answers.length),
          },
        }
      : {}),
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
  played?: (index: number) => boolean,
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
    // nur gespielte Fragen zählen (Einstieg später, vorzeitig beendet)
    board.questionTags = questions.map((q, i) =>
      logicFor(q).scored && (!played || played(i)) ? (q.tags ?? []) : null,
    )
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
  const teamRound = q ? hasTeamRound(logicFor(q), settings, game.mode) : false

  // Frage (bzw. Runde 1 der Teamrunde) endet: nicht abgeschickte Stände übernehmen – vor dem
  // Berechnen (Verteilung, Teamverteilung) und noch einmal danach für Nachzügler
  const closing = closingRound(ctx, target, settings)
  if (closing)
    await backend.promoteDrafts(game.id, closing.index, closing.round, closing.responseMs)

  switch (target.status) {
    case 'question': {
      const logic = logicFor(q)
      if (teamRound && target.round === 2) {
        // Verteilung je Team aus Runde 1 – vor dem Phasenwechsel speichern, damit sie
        // da ist, sobald die Geräte Runde 2 sehen (Lösung wird erst bei 'reveal' geprüft)
        const [players, round1] = await Promise.all([
          backend.listPlayers(game.id),
          backend.listAnswers(game.id, target.index, 1),
        ])
        await backend.saveTeamHints(
          game.id,
          target.index,
          buildTeamHints(q, round1, players, logic),
        )
        change.durationS = settings.teamRoundTime + TEAM_TRANSITION_S
      } else {
        change.durationS = timeLimitFor(q, settings, logic.hasAnswer)
      }
      change.fields = {
        publicQuestion: buildPublicQuestion(
          q,
          target.index,
          settings,
          logic,
          teamRound ? { round: target.round } : undefined,
        ),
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
      const results = gradeAnswers(
        q,
        answers,
        settings,
        logic,
        gradeOptionsFor(target.round, teamRound, settings),
      )
      // Teamrunde: Runde 1 erst jetzt prüfen – sonst sähe das Gerät vorab, ob es richtig lag
      let round1: { answers: AnswerRow[]; results: AnswerResult[] } | undefined
      if (teamRound && target.round === 2) {
        const r1 = await backend.listAnswers(game.id, target.index, 1)
        round1 = {
          answers: r1,
          results: gradeAnswers(q, r1, settings, logic, gradeOptionsFor(1, true, settings)),
        }
      }
      const all = [...(round1?.results ?? []), ...results]
      if (all.length) await backend.applyResults(game.id, all)
      change.fields = { reveal: buildReveal(q, target.index, answers, results, logic, round1) }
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
        leaderboard: leaderboardFor(
          players,
          settings,
          true,
          questions,
          logicFor,
          teams,
          undefined,
          playedRange(target, settings, questions.length).has,
        ),
      }
      break
    }
    case 'lobby':
      break
  }
  const next = await backend.startPhase(game.id, change)
  if (closing)
    await backend.promoteDrafts(game.id, closing.index, closing.round, closing.responseMs)
  return next
}

/**
 * Welche Runde endet mit diesem Phasenwechsel (Frage → geschlossen bzw. Runde 1 → Runde 2)?
 * Überspringen und Springen werten nichts. Als Antwortzeit übernommener Stände gilt das
 * Zeitende – Nicht-Abschicken bringt bei der Schnelligkeit keinen Vorteil.
 */
function closingRound(
  ctx: HostContext,
  target: Phase,
  settings: GameSettings,
): { index: number; round: number; responseMs: number | null } | null {
  const { game, questions, logicFor } = ctx
  if (game.status !== 'question' || target.index !== game.currentIndex) return null
  const q = questions[game.currentIndex]
  if (!q || !logicFor(q).hasAnswer) return null
  const ends =
    target.status === 'closed' || (target.status === 'question' && target.round > game.round)
  if (!ends) return null
  const logic = logicFor(q)
  const round2 = game.round === 2 && hasTeamRound(logic, settings, game.mode)
  const limitS = round2
    ? settings.teamRoundTime + TEAM_TRANSITION_S
    : timeLimitFor(q, settings, logic.hasAnswer)
  return { index: game.currentIndex, round: game.round, responseMs: limitS ? limitS * 1000 : null }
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
  return goToPhase(ctx, nextPhase(phaseOf(ctx.game), { ...ctx, settings, mode: ctx.game.mode }))
}

/** „Quiz beenden“: vorzeitig zum Ende (Podium bzw. „beendet“); die laufende Frage zählt nicht */
export function endGame(ctx: HostContext): Promise<GameRow> {
  return goToPhase(ctx, endPhase(phaseOf(ctx.game)))
}

/** „Überspringen“ */
export function skip(ctx: HostContext): Promise<GameRow> {
  const settings = resolveSettings(ctx.game.settings)
  return goToPhase(ctx, skipPhase(phaseOf(ctx.game), { ...ctx, settings }))
}
