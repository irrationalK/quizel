/**
 * Beispiel-Spielstand für die Vorschau: 24 simulierte Antworten (ca. 60 % richtig),
 * daraus Verteilung und Auflösung – wie im echten Spiel über core/hostFlow.
 */
import type { AnswerRow, GameRow } from '../../core/backend'
import {
  buildDistribution,
  buildPublicQuestion,
  buildReveal,
  gradeAnswers,
} from '../../core/hostFlow'
import { resolveSettings, type PartialSettings } from '../../core/settings'
import type { BaseQuestion } from '../../core/types'
import { getLogicFor } from '../../questions/logicRegistry'

export const SAMPLE_PLAYERS = 24

/** Reproduzierbarer Zufall, damit die Vorschau beim Tippen nicht springt */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function sampleAnswers(q: BaseQuestion, count = SAMPLE_PLAYERS): AnswerRow[] {
  const logic = getLogicFor(q)
  if (!logic.hasAnswer) return []
  const random = seededRandom(42)
  return Array.from({ length: count }, (_, i) => ({
    id: `a${i}`,
    playerId: `p${i}`,
    questionIndex: 0,
    round: 1,
    payload: logic.sampleAnswer(q, random() < 0.6, random),
    confidence: null,
    responseMs: null,
    correctness: null,
    points: null,
    feedback: null,
    autoSubmitted: false,
  }))
}

/** Spielzeile im gewünschten Zustand, ohne Datenbank */
export function previewGame(
  q: BaseQuestion,
  opts: {
    index: number
    count: number
    title: string
    settings: PartialSettings
    status: 'question' | 'closed' | 'reveal'
  },
): GameRow {
  const settings = resolveSettings(opts.settings)
  const logic = getLogicFor(q)
  const publicQuestion = buildPublicQuestion(q, opts.index, settings, logic)
  const answers = sampleAnswers(q)
  const results = gradeAnswers(q, answers, settings, logic)
  const now = Date.now()
  return {
    id: 'vorschau',
    pin: '000000',
    quizId: null,
    quizTitle: opts.title,
    mode: 'single',
    settings: opts.settings,
    status: opts.status,
    currentIndex: opts.index,
    round: 1,
    questionCount: opts.count,
    publicQuestion,
    distribution: opts.status === 'closed' ? buildDistribution(q, answers, logic) : null,
    reveal: opts.status === 'reveal' ? buildReveal(q, opts.index, answers, results, logic) : null,
    leaderboard: null,
    phaseStartedAt: new Date(now).toISOString(),
    phaseEndsAt: publicQuestion.timeLimit
      ? new Date(now + publicQuestion.timeLimit * 1000).toISOString()
      : null,
    createdAt: new Date(now).toISOString(),
  }
}
