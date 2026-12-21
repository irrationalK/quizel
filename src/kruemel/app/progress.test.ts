import { describe, expect, it } from 'vitest'
import type { PublicQuestion } from '../../core/types'
import type { MyAttempt } from '../backend'
import { questionMarks } from './progress'

const q = (type: string, index: number) => ({ id: `q${index}`, index, type }) as PublicQuestion
const att = (questionIndex: number, attempt: number, correctness: number | null, closed: boolean) =>
  ({ questionIndex, attempt, correctness, closed }) as MyAttempt

describe('questionMarks', () => {
  it('bester Versuch, offen, Info und Umfrage', () => {
    const questions = ['mc', 'mc', 'mc', 'mc', 'slide', 'poll', 'number'].map(q)
    const marks = questionMarks(questions, [
      att(0, 1, 0, false),
      att(0, 2, 1, true),
      att(1, 1, 0.5, false),
      att(1, 2, 0, true),
      att(2, 1, 0, false),
      att(3, 1, 0, false),
      att(3, 2, 0, true),
      att(5, 1, null, true),
    ])
    expect(marks.map((m) => m.text)).toEqual([
      'richtig',
      'teilweise richtig',
      'noch ein Versuch',
      'falsch',
      'Info',
      'abgegeben',
      'nicht bearbeitet',
    ])
  })
})
