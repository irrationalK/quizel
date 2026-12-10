/**
 * Auswertung eines Spiels für die Lehrkraft (CLAUDE.md 9) – reine Funktionen.
 * Grundlage: Fragen-Schnappschuss, Spieler, Teams und alle Antworten (mit correctness aus apply_results).
 */
import type { QuestionLogic } from '../questions/types'
import type { AnswerRow, PlayerRow, TeamRow } from './backend'
import { buildPublicQuestion, buildReveal } from './hostFlow'
import { resolveSettings, type GameSettings } from './settings'
import { isSureWrong, resultKind, UNTAGGED, type ResultKind } from './summary'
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
  /** Sicherheitsabfrage: falsch beantwortet und „sicher“ (Runde 1) */
  sureWrong: number
  /** nur Teamrunde: Runde 2 im Vergleich zu Runde 1 (Werte oben = Runde 1) */
  round2: RoundTwoStats | null
}

export type RoundTwoStats = {
  answered: number
  /** ⌀ correctness in Runde 2 über alle Teilnehmenden */
  share: number
  /** Anteil vollständig richtiger unter den Antworten in Runde 2 */
  fullyCorrect: number
  /** Runde 1 nicht vollständig richtig (oder keine Antwort) → Runde 2 vollständig richtig */
  improved: number
  /** Runde 1 vollständig richtig → Runde 2 nicht (oder keine Antwort) */
  worsened: number
}

/** Teamrunde: Wechsel je Team über alle Fragen */
export type TeamChange = {
  team: TeamRow
  members: number
  improved: number
  worsened: number
}

/** Sicherheitsabfrage: Ergebnis (Runde 1) × Angabe 1 sicher, 2 unsicher, 3 geraten */
export type ConfidenceMatrix = { kind: ResultKind; counts: [number, number, number] }[]

export type TagStats = { tag: string; questions: number; share: number; level: Level }

export type PlayerCell = {
  /** Runde 1 (allein) */
  correctness: number | null
  /** Punkte der Frage (alle Runden) */
  points: number | null
  responseMs: number | null
  confidence: number | null
  /** Teamrunde: correctness in Runde 2 (undefined = keine Teamrunde) */
  correctness2?: number | null
  /** nicht abgeschickt: letzter Stand wurde gewertet (in einer der Runden) */
  autoSubmitted: boolean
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
  /** Teamrunde gespielt (mindestens eine Antwort in Runde 2) */
  teamRound: boolean
  /** nur Teamrunde: Wechsel je Team */
  teams: TeamChange[]
  /** nur mit Sicherheitsabfrage (mindestens eine Angabe) */
  confidence: ConfidenceMatrix | null
  /** mindestens eine Antwort wurde nicht abgeschickt, sondern als letzter Stand übernommen */
  autoSubmitted: boolean
  /** Fragen (Index), die nicht gespielt wurden (Einstieg später, vorzeitig beendet) */
  notPlayed: number[]
}

const fully = (a: AnswerRow | undefined) => (a?.correctness ?? 0) >= 1

function groupByQuestion(answers: readonly AnswerRow[]) {
  const byQuestion = new Map<number, AnswerRow[]>()
  for (const a of answers) {
    const list = byQuestion.get(a.questionIndex) ?? []
    list.push(a)
    byQuestion.set(a.questionIndex, list)
  }
  return byQuestion
}

const asResults = (list: readonly AnswerRow[]) =>
  list.map((a) => ({
    answerId: a.id,
    correctness: a.correctness ?? 0,
    points: a.points ?? 0,
    feedback: a.feedback,
  }))

const mean = (values: readonly number[]) =>
  values.length ? values.reduce((s, v) => s + v, 0) / values.length : null

export function buildResults(input: {
  questions: readonly BaseQuestion[]
  players: readonly PlayerRow[]
  teams: readonly TeamRow[]
  answers: readonly AnswerRow[]
  settings: PartialSettings
  logicFor: LogicFor
  /** gespielte Fragen (siehe gameFlow.playedRange); fehlt = alle */
  played?: (index: number) => boolean
}): GameResults {
  const settings = resolveSettings(input.settings)
  const active = input.players.filter((p) => !p.kicked)
  const activeIds = new Set(active.map((p) => p.id))
  const mine = input.answers.filter((a) => activeIds.has(a.playerId))
  // Grundlage ist Runde 1 (allein); Runde 2 nur bei der Teamrunde (CLAUDE.md 6.6, 9)
  const answers = mine.filter((a) => a.round === 1)
  const byQuestion = groupByQuestion(answers)
  const byQuestion2 = groupByQuestion(mine.filter((a) => a.round === 2))
  const participants = active.length

  const questions: QuestionStats[] = []
  const notPlayed: number[] = []
  input.questions.forEach((q, index) => {
    if (input.played && !input.played(index)) {
      notPlayed.push(index)
      return
    }
    const logic = input.logicFor(q)
    if (!logic.hasAnswer) return
    const list = byQuestion.get(index) ?? []
    const list2 = byQuestion2.get(index) ?? []
    const results = asResults(list)
    let round2: RoundTwoStats | null = null
    if (logic.scored && list2.length > 0) {
      const first = new Map(list.map((a) => [a.playerId, a]))
      const second = new Map(list2.map((a) => [a.playerId, a]))
      let improved = 0
      let worsened = 0
      for (const p of active) {
        const before = fully(first.get(p.id))
        const after = fully(second.get(p.id))
        if (!before && after) improved++
        if (before && !after) worsened++
      }
      round2 = {
        answered: list2.length,
        share: participants
          ? list2.reduce((s, a) => s + (a.correctness ?? 0), 0) / participants
          : 0,
        fullyCorrect: list2.filter((a) => fully(a)).length / list2.length,
        improved,
        worsened,
      }
    }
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
      reveal: round2
        ? buildReveal(q, index, list2, asResults(list2), logic, { answers: list, results })
        : buildReveal(q, index, list, results, logic),
      sureWrong: logic.scored ? list.filter(isSureWrong).length : 0,
      round2,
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
  const answer2Of = new Map(
    mine.filter((a) => a.round === 2).map((a) => [`${a.playerId}:${a.questionIndex}`, a]),
  )
  const teamById = new Map(input.teams.map((t) => [t.id, t]))
  const players: PlayerResult[] = active.map((player) => {
    const cells: PlayerCell[] = input.questions.map(() => null)
    let correct = 0
    let sum = 0
    for (const s of questions) {
      const a = answerOf.get(`${player.id}:${s.index}`)
      const a2 = s.round2 ? answer2Of.get(`${player.id}:${s.index}`) : undefined
      if (a || a2) {
        cells[s.index] = {
          correctness: s.scored && a ? (a.correctness ?? 0) : null,
          points: s.scored ? (a?.points ?? 0) + (a2?.points ?? 0) : null,
          responseMs: a?.responseMs ?? null,
          confidence: a?.confidence ?? null,
          ...(s.round2 ? { correctness2: a2 ? (a2.correctness ?? 0) : null } : {}),
          autoSubmitted: !!a?.autoSubmitted || !!a2?.autoSubmitted,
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

  // Teamrunde: Wechsel je Team (Mitglieder = aktive Spieler im Team)
  const teamRound = questions.some((s) => s.round2)
  const teams: TeamChange[] = teamRound
    ? input.teams.map((team) => {
        const members = active.filter((p) => p.teamId === team.id)
        let improved = 0
        let worsened = 0
        for (const s of questions) {
          if (!s.round2) continue
          for (const p of members) {
            const before = fully(answerOf.get(`${p.id}:${s.index}`))
            const after = fully(answer2Of.get(`${p.id}:${s.index}`))
            if (!before && after) improved++
            if (before && !after) worsened++
          }
        }
        return { team, members: members.length, improved, worsened }
      })
    : []

  // Sicherheitsabfrage: Ergebnis × Angabe (Runde 1, bewertete Fragen)
  const scoredIndex = new Set(scored.map((s) => s.index))
  const withConfidence = answers.filter(
    (a) => a.confidence != null && scoredIndex.has(a.questionIndex),
  )
  const confidence: ConfidenceMatrix | null = withConfidence.length
    ? (['correct', 'partial', 'wrong'] as const).map((kind) => ({
        kind,
        counts: [1, 2, 3].map(
          (c) =>
            withConfidence.filter((a) => a.confidence === c && resultKind(a.correctness) === kind)
              .length,
        ) as [number, number, number],
      }))
    : null

  return {
    settings,
    participants,
    share: scored.length ? (mean(scored.map((s) => s.share ?? 0)) ?? 0) : null,
    questions,
    tags,
    players,
    teamRound,
    teams,
    confidence,
    autoSubmitted: mine.some((a) => a.autoSubmitted && !notPlayed.includes(a.questionIndex)),
    notPlayed,
  }
}

/** Fragennummern zusammengefasst, z. B. [0, 1, 2, 7] → „1–3, 8“ */
export function questionRanges(indices: readonly number[]): string {
  const sorted = [...indices].sort((a, b) => a - b)
  const parts: string[] = []
  for (let i = 0; i < sorted.length; i++) {
    const start = sorted[i]
    while (i + 1 < sorted.length && sorted[i + 1] === sorted[i] + 1) i++
    parts.push(start === sorted[i] ? `${start + 1}` : `${start + 1}–${sorted[i] + 1}`)
  }
  return parts.join(', ')
}
