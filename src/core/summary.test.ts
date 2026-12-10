import { describe, expect, it } from 'vitest'
import type { AnswerRow } from './backend'
import { buildSummary, resultKind, UNTAGGED } from './summary'

const answer = (
  questionIndex: number,
  correctness: number | null,
  round = 1,
  confidence: number | null = null,
): AnswerRow => ({
  id: `${questionIndex}-${round}`,
  playerId: 'p',
  questionIndex,
  round,
  payload: {},
  confidence,
  responseMs: 1000,
  correctness,
  points: null,
  feedback: null,
  autoSubmitted: false,
})

describe('resultKind', () => {
  it('ordnet correctness zu', () => {
    expect(resultKind(1)).toBe('correct')
    expect(resultKind(0.5)).toBe('partial')
    expect(resultKind(0)).toBe('wrong')
    expect(resultKind(null)).toBe('wrong')
  })
})

describe('buildSummary', () => {
  it('gruppiert nach Tags, unbeantwortet zählt als falsch', () => {
    const s = buildSummary(
      [['Symmetrie'], ['Symmetrie', 'Nullstellen'], ['Nullstellen'], ['Symmetrie']],
      [answer(0, 1), answer(1, 0.5), answer(2, 1)],
    )
    expect(s).toEqual({
      correct: 2,
      total: 4,
      byTag: [
        { tag: 'Symmetrie', correct: 1, total: 3 },
        { tag: 'Nullstellen', correct: 1, total: 2 },
      ],
      improved: [],
      sureWrong: [],
    })
  })

  it('überspringt unbewertete Fragen und sammelt Fragen ohne Tag', () => {
    const s = buildSummary([null, [], []], [answer(0, 1), answer(1, 1)])
    expect(s.total).toBe(2)
    expect(s.byTag).toEqual([{ tag: UNTAGGED, correct: 1, total: 2 }])
  })

  it('wertet Runde 1 (allein) und markiert Verbesserungen in Runde 2', () => {
    const s = buildSummary(
      [['A'], ['A'], ['B'], ['B']],
      [
        answer(0, 1, 2),
        answer(0, 0, 1), // verbessert
        answer(1, 1, 1),
        answer(1, 0, 2), // verschlechtert: zählt trotzdem als richtig
        answer(2, 0.5, 1),
        answer(2, 0.5, 2), // teilweise bleibt teilweise
        answer(3, 1, 2), // Runde 1 nicht beantwortet → verbessert
      ],
    )
    expect(s.correct).toBe(1)
    expect(s.byTag).toEqual([
      { tag: 'A', correct: 1, total: 2 },
      { tag: 'B', correct: 0, total: 2 },
    ])
    expect(s.improved).toEqual([0, 3])
  })

  it('markiert „falsch, aber sicher“ nur in Runde 1', () => {
    const s = buildSummary(
      [['A'], ['A'], ['A'], ['A']],
      [answer(0, 0, 1, 1), answer(1, 0.5, 1, 1), answer(2, 1, 1, 1), answer(3, 0, 1, 3)],
    )
    expect(s.sureWrong).toEqual([0, 1])
  })
})
