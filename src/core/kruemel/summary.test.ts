import { describe, expect, it } from 'vitest'
import type { Attempt } from './grading'
import { kruemelSummary } from './summary'

const t = (questionIndex: number, attempt: number, correctness: number | null): Attempt => ({
  questionIndex,
  attempt,
  correctness,
  closed: true,
  createdAt: '2027-01-10T10:00:00Z',
})

describe('kruemelSummary', () => {
  it('Prozent, richtig, Themen und Verbesserungen', () => {
    const questions = [
      { type: 'mc', tags: ['Brüche'] },
      { type: 'number', tags: ['Brüche', 'Rechnen'] },
      { type: 'slide' },
      { type: 'poll' },
      { type: 'truefalse', tags: ['Rechnen'] },
    ]
    const s = kruemelSummary(questions, [
      t(0, 1, 0),
      t(0, 2, 1),
      t(1, 1, 0.5),
      t(1, 2, 0.5),
      t(3, 1, null),
    ])
    expect(s.graded).toBe(3)
    expect(s.correct).toBe(1)
    expect(s.score).toBe(0.5)
    expect(s.improved).toBe(1)
    expect(s.tags).toEqual([
      { tag: 'Brüche', correct: 1, total: 2 },
      { tag: 'Rechnen', correct: 0, total: 2 },
    ])
  })
})
