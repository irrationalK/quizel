import { describe, expect, it } from 'vitest'
import type { AnswerRow } from './backend'
import { buildSummary, resultKind, UNTAGGED } from './summary'

const answer = (questionIndex: number, correctness: number | null, round = 1): AnswerRow => ({
  id: `${questionIndex}-${round}`,
  playerId: 'p',
  questionIndex,
  round,
  payload: {},
  confidence: null,
  responseMs: 1000,
  correctness,
  points: null,
  feedback: null,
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
    })
  })

  it('überspringt unbewertete Fragen und sammelt Fragen ohne Tag', () => {
    const s = buildSummary([null, [], []], [answer(0, 1), answer(1, 1)])
    expect(s.total).toBe(2)
    expect(s.byTag).toEqual([{ tag: UNTAGGED, correct: 1, total: 2 }])
  })

  it('nimmt bei Neuabstimmung die letzte Runde', () => {
    const s = buildSummary([['A']], [answer(0, 1, 2), answer(0, 0, 1)])
    expect(s.correct).toBe(1)
  })
})
