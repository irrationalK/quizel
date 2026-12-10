/**
 * Auswertung eines Spiels für die Lehrkraft (CLAUDE.md 9) – reine Funktionen.
 * Grundlage: Fragen-Schnappschuss, Spieler, Teams und alle Antworten (mit correctness aus apply_results).
 */
import type { QuestionLogic } from '../questions/types'
import type { AnswerRow, PlayerRow, TeamRow } from './backend'
import { buildPublicQuestion, buildReveal } from './hostFlow'
import { resolveSettings, type GameSettings } from './settings'
import { UNTAGGED } from './summary'
import type { PartialSettings } from './settings'
import type { BaseQuestion, PublicQuestion, RevealInfo } from './types'

type LogicFor = (q: BaseQuestion) => QuestionLogic

/** Ampel der Diagnose-Übersicht */
export type Level = 'good' | 'medium' | 'low'

/** ab 75 % grün, ab 50 % gelb, darunter rot */
export function levelFor(share: number): Level {
  if (share >= 0.75) return 'good'
  if (share >= 0.5) return 'medium'
  return 'low'
}

export type QuestionStats = {
  index: number
  question: BaseQuestion
  /** Bezeichnung des Aufgabentyps, z. B. „Multiple Choice“ */
  typeLabel: string
  publicQuestion: PublicQuestion
  scored: boolean
  /** Antworten aktiver Spieler */
  answered: number
  /** aktive Spieler insgesamt */
  participants: number
  /** ⌀ correctness über alle Teilnehmenden (keine Antwort = 0), null bei Umfragen */
  share: number | null
  /** Anteil vollständig richtiger unter den Antworten */
  fullyCorrect: number | null
  avgResponseMs: number | null
  /** häufigste Rückmeldung bei nicht vollständig richtigen Antworten (typischer Fehler) */
  topMistake: { text: string; count: number } | null
  reveal: RevealInfo
}

export type TagStats = { tag: string; questions: number; share: number; level: Level }

export type PlayerCell = {
  correctness: number | null
  points: number | null
  responseMs: number | null
} | null

export type PlayerResult = {
  player: PlayerRow
  team: TeamRow | null
  score: number
  /** vollständig richtig / bewertete Fragen */
  correct: number
  /** ⌀ correctness über bewertete Fragen */
  share: number
  /** je Frage (Index wie questions); null = nicht beantwortet bzw. nicht bewertet */
  cells: PlayerCell[]
}

export type GameResults = {
  settings: GameSettings
  participants: number
  /** ⌀ correctness über alle bewerteten Fragen und Teilnehmenden */
  share: number | null
  questions: QuestionStats[]
  tags: TagStats[]
  players: PlayerResult[]
}

/** Letzte Runde je Spieler und Frage */
function latestAnswers(answers: readonly AnswerRow[]) {
  const map = new Map<string, AnswerRow>()
  for (const a of answers) {
    const key = `${a.playerId}:${a.questionIndex}`
    const prev = map.get(key)
    if (!prev || a.round > prev.round) map.set(key, a)
  }
  return [...map.values()]
}

const mean = (values: readonly number[]) =>
  values.length ? values.reduce((s, v) => s + v, 0) / values.length : null

export function buildResults(input: {
  questions: readonly BaseQuestion[]
  players: readonly PlayerRow[]
  teams: readonly TeamRow[]
  answers: readonly AnswerRow[]
  settings: PartialSettings
  logicFor: LogicFor
}): GameResults {
  const settings = resolveSettings(input.settings)
  const active = input.players.filter((p) => !p.kicked)
  const activeIds = new Set(active.map((p) => p.id))
  const answers = latestAnswers(input.answers).filter((a) => activeIds.has(a.playerId))
  const byQuestion = new Map<number, AnswerRow[]>()
  for (const a of answers) {
    const list = byQuestion.get(a.questionIndex) ?? []
    list.push(a)
    byQuestion.set(a.questionIndex, list)
  }
  const participants = active.length

  const questions: QuestionStats[] = []
  input.questions.forEach((q, index) => {
    const logic = input.logicFor(q)
    if (!logic.hasAnswer) return
    const list = byQuestion.get(index) ?? []
    const results = list.map((a) => ({
      answerId: a.id,
      correctness: a.correctness ?? 0,
      points: a.points ?? 0,
      feedback: a.feedback,
    }))
    const mistakes = new Map<string, number>()
    for (const a of list) {
      if ((a.correctness ?? 0) < 1 && a.feedback) {
        mistakes.set(a.feedback, (mistakes.get(a.feedback) ?? 0) + 1)
      }
    }
    const top = [...mistakes.entries()].sort((x, y) => y[1] - x[1])[0]
    const sum = list.reduce((s, a) => s + (a.correctness ?? 0), 0)
    questions.push({
      index,
      question: q,
      typeLabel: logic.label,
      publicQuestion: buildPublicQuestion(q, index, settings, logic),
      scored: logic.scored,
      answered: list.length,
      participants,
      share: logic.scored ? (participants ? sum / participants : 0) : null,
      fullyCorrect: logic.scored
        ? list.length
          ? list.filter((a) => (a.correctness ?? 0) >= 1).length / list.length
          : 0
        : null,
      avgResponseMs: mean(list.flatMap((a) => (a.responseMs == null ? [] : [a.responseMs]))),
      topMistake: logic.scored && top ? { text: top[0], count: top[1] } : null,
      reveal: buildReveal(q, index, list, results, logic),
    })
  })

  const scored = questions.filter((s) => s.scored)

  // Themen: ⌀ correctness über alle Teilnehmenden und Fragen mit diesem Tag
  const tagMap = new Map<string, { questions: number; sum: number; n: number }>()
  for (const s of scored) {
    const tags = s.question.tags?.length ? s.question.tags : [UNTAGGED]
    for (const tag of tags) {
      const t = tagMap.get(tag) ?? { questions: 0, sum: 0, n: 0 }
      t.questions++
      t.sum += (s.share ?? 0) * participants
      t.n += participants
      tagMap.set(tag, t)
    }
  }
  const tags: TagStats[] = [...tagMap.entries()].map(([tag, t]) => {
    const share = t.n ? t.sum / t.n : 0
    return { tag, questions: t.questions, share, level: levelFor(share) }
  })
  tags.sort((a, b) => a.share - b.share || a.tag.localeCompare(b.tag, 'de'))

  // Je Person
  const answerOf = new Map(answers.map((a) => [`${a.playerId}:${a.questionIndex}`, a]))
  const teamById = new Map(input.teams.map((t) => [t.id, t]))
  const players: PlayerResult[] = active.map((player) => {
    const cells: PlayerCell[] = input.questions.map(() => null)
    let correct = 0
    let sum = 0
    for (const s of questions) {
      const a = answerOf.get(`${player.id}:${s.index}`)
      if (a) {
        cells[s.index] = {
          correctness: s.scored ? (a.correctness ?? 0) : null,
          points: s.scored ? (a.points ?? 0) : null,
          responseMs: a.responseMs,
        }
      }
      if (s.scored && a) {
        sum += a.correctness ?? 0
        if ((a.correctness ?? 0) >= 1) correct++
      }
    }
    return {
      player,
      team: player.teamId ? (teamById.get(player.teamId) ?? null) : null,
      score: player.score,
      correct,
      share: scored.length ? sum / scored.length : 0,
      cells,
    }
  })
  players.sort(
    (a, b) =>
      (settings.scoring ? b.score - a.score : 0) ||
      b.share - a.share ||
      a.player.nickname.localeCompare(b.player.nickname, 'de'),
  )

  return {
    settings,
    participants,
    share: scored.length ? (mean(scored.map((s) => s.share ?? 0)) ?? 0) : null,
    questions,
    tags,
    players,
  }
}
