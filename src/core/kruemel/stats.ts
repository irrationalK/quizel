// Auswertung einer Hausaufgabe (KRUEMEL.md 8): je Frage 1. Versuch und gesamt, häufigster Fehler,
// Verteilung/Lösung, Diagnose nach Themen auf Basis der gewerteten (besten) Ergebnisse.
import type { QuestionLogic } from '../../questions/types'
import type { AnswerRow } from '../backend'
import { buildReveal } from '../hostFlow'
import { levelFor, type TagStats } from '../results'
import { UNTAGGED } from '../summary'
import type { BaseQuestion, PublicQuestion, RevealInfo } from '../types'
import { assignmentPublicQuestion, type StudentAttempt, type StudentRef } from './assignment'

/** Versuch mit Antwort und Rückmeldung (für Verteilung und häufigsten Fehler) */
export type DetailAttempt = StudentAttempt & { payload: unknown; feedback: string | null }

export type KruemelQuestionStats = {
  index: number
  question: BaseQuestion
  typeLabel: string
  publicQuestion: PublicQuestion
  scored: boolean
  /** Kinder mit mindestens einem Versuch */
  answered: number
  /** Kinder der Übersicht (aktiv oder mit Abgaben) */
  participants: number
  /** ⌀ correctness im 1. Versuch über alle Kinder (nichts bearbeitet = 0), null bei Umfragen */
  firstShare: number | null
  /** ⌀ bester Versuch über alle Kinder */
  bestShare: number | null
  /** Kinder mit 2. Versuch */
  secondTries: number
  /** 1. Versuch nicht vollständig richtig, 2. Versuch vollständig richtig */
  improved: number
  /** häufigste Rückmeldung nicht vollständig richtiger Versuche */
  topMistake: { text: string; count: number } | null
  /** Verteilung der letzten Versuche; round1 = 1. Versuche (nur wenn es 2. Versuche gibt) */
  reveal: RevealInfo
}

export type KruemelStats = {
  participants: number
  /** ⌀ bester Versuch über alle gewerteten Fragen, null ohne gewertete Fragen */
  share: number | null
  questions: KruemelQuestionStats[]
  tags: TagStats[]
}

const toRow = (a: DetailAttempt): AnswerRow => ({
  id: `${a.studentId}:${a.questionIndex}:${a.attempt}`,
  playerId: a.studentId,
  questionIndex: a.questionIndex,
  round: a.attempt,
  payload: a.payload,
  confidence: null,
  responseMs: null,
  correctness: a.correctness,
  points: null,
  feedback: a.feedback,
  autoSubmitted: false,
})

const toResult = (a: DetailAttempt) => ({
  answerId: `${a.studentId}:${a.questionIndex}:${a.attempt}`,
  correctness: a.correctness ?? 0,
  points: 0,
  feedback: a.feedback,
})

export function assignmentStats(input: {
  questions: readonly BaseQuestion[]
  /** Kinder der Übersicht (siehe assignmentOverview) */
  students: readonly StudentRef[]
  attempts: readonly DetailAttempt[]
  logicFor: (q: BaseQuestion) => QuestionLogic
}): KruemelStats {
  const ids = new Set(input.students.map((s) => s.id))
  const attempts = input.attempts.filter((a) => ids.has(a.studentId))
  const participants = ids.size
  const questions: KruemelQuestionStats[] = []

  input.questions.forEach((q, index) => {
    const logic = input.logicFor(q)
    if (!logic.hasAnswer) return
    const own = attempts.filter((a) => a.questionIndex === index)
    const first = new Map<string, DetailAttempt>()
    const last = new Map<string, DetailAttempt>()
    const best = new Map<string, number>()
    for (const a of own) {
      if (a.attempt === 1) first.set(a.studentId, a)
      const prev = last.get(a.studentId)
      if (!prev || a.attempt > prev.attempt) last.set(a.studentId, a)
      if (a.correctness != null) {
        best.set(a.studentId, Math.max(best.get(a.studentId) ?? 0, a.correctness))
      }
    }
    const firsts = [...first.values()]
    const lasts = [...last.values()]
    const seconds = own.filter((a) => a.attempt === 2)
    const full = (a: DetailAttempt | undefined) => (a?.correctness ?? 0) >= 1
    const improved = seconds.filter((a) => full(a) && !full(first.get(a.studentId))).length

    const mistakes = new Map<string, number>()
    for (const a of own) {
      if ((a.correctness ?? 0) < 1 && a.feedback) {
        mistakes.set(a.feedback, (mistakes.get(a.feedback) ?? 0) + 1)
      }
    }
    const top = [...mistakes.entries()].sort((x, y) => y[1] - x[1])[0]

    questions.push({
      index,
      question: q,
      typeLabel: logic.label,
      publicQuestion: assignmentPublicQuestion(q, index, logic),
      scored: logic.scored,
      answered: last.size,
      participants,
      firstShare: logic.scored
        ? participants
          ? sum(firsts.map((a) => a.correctness ?? 0)) / participants
          : 0
        : null,
      bestShare: logic.scored ? (participants ? sum([...best.values()]) / participants : 0) : null,
      secondTries: seconds.length,
      improved: logic.scored ? improved : 0,
      topMistake: logic.scored && top ? { text: top[0], count: top[1] } : null,
      reveal: buildReveal(
        q,
        index,
        lasts.map(toRow),
        lasts.map(toResult),
        logic,
        seconds.length > 0
          ? { answers: firsts.map(toRow), results: firsts.map(toResult) }
          : undefined,
      ),
    })
  })

  const scored = questions.filter((s) => s.scored)
  const tagMap = new Map<string, { questions: number; sum: number }>()
  for (const s of scored) {
    for (const tag of s.question.tags?.length ? s.question.tags : [UNTAGGED]) {
      const t = tagMap.get(tag) ?? { questions: 0, sum: 0 }
      t.questions++
      t.sum += s.bestShare ?? 0
      tagMap.set(tag, t)
    }
  }
  const tags: TagStats[] = [...tagMap.entries()].map(([tag, t]) => {
    const share = t.sum / t.questions
    return { tag, questions: t.questions, share, level: levelFor(share) }
  })
  tags.sort((a, b) => a.share - b.share || a.tag.localeCompare(b.tag, 'de'))

  return {
    participants,
    share: scored.length ? sum(scored.map((s) => s.bestShare ?? 0)) / scored.length : null,
    questions,
    tags,
  }
}

function sum(values: readonly number[]) {
  return values.reduce((s, v) => s + v, 0)
}
