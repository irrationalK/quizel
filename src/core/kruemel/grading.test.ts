import { describe, expect, it } from 'vitest'
import {
  assignmentScore,
  assignmentStatus,
  closesQuestion,
  finishedAt,
  scorePercent,
  type Attempt,
} from './grading'

const at = (
  questionIndex: number,
  attempt: number,
  correctness: number | null,
  closed: boolean,
  createdAt = '2027-01-10T10:00:00Z',
): Attempt => ({ questionIndex, attempt, correctness, closed, createdAt })

const TYPES = ['truefalse', 'mc', 'poll', 'slide']
const DUE = '2027-01-12T08:00:00Z'

describe('Lernkrümel-Wertung', () => {
  it('schließt eine Frage bei richtig, im 2. Versuch oder bei Umfrage', () => {
    expect(closesQuestion('mc', 1, 1)).toBe(true)
    expect(closesQuestion('mc', 1, 0.5)).toBe(false)
    expect(closesQuestion('mc', 2, 0)).toBe(true)
    expect(closesQuestion('poll', 1, null)).toBe(true)
  })

  it('bester Versuch zählt, anteilig, ohne Umfrage/Infofolie, fehlende = 0', () => {
    expect(assignmentScore(TYPES, [])).toBe(0)
    const attempts = [
      at(0, 1, 1, true),
      at(1, 1, 0, false),
      at(1, 2, 0.5, true),
      at(2, 1, null, true),
    ]
    expect(assignmentScore(TYPES, attempts)).toBe(0.75)
    expect(scorePercent(assignmentScore(TYPES, attempts))).toBe(75)
    // 2. Versuch schlechter als der 1.: der bessere zählt
    expect(assignmentScore(['mc'], [at(0, 1, 0.5, false), at(0, 2, 0, true)])).toBe(0.5)
    // nur ungewertete Fragen
    expect(assignmentScore(['poll', 'slide'], [])).toBe(1)
  })

  it('Status: fehlt, angefangen, erledigt, verspätet, unvollständig', () => {
    const before = new Date('2027-01-11T12:00:00Z')
    const after = new Date('2027-01-13T12:00:00Z')
    expect(assignmentStatus(TYPES, [], DUE, before)).toBe('missing')
    const part = [at(0, 1, 1, true)]
    expect(assignmentStatus(TYPES, part, DUE, before)).toBe('started')
    expect(assignmentStatus(TYPES, part, DUE, after)).toBe('incomplete')
    // offener 1. Versuch zählt noch nicht als abgeschlossen
    const open = [...part, at(1, 1, 0, false), at(2, 1, null, true)]
    expect(finishedAt(TYPES, open)).toBeNull()
    const done = [
      ...part,
      at(1, 1, 0, false),
      at(1, 2, 1, true, '2027-01-11T09:00:00Z'),
      at(2, 1, null, true),
    ]
    expect(finishedAt(TYPES, done)).toBe('2027-01-11T09:00:00Z')
    expect(assignmentStatus(TYPES, done, DUE, after)).toBe('done')
    const late = [...part, at(1, 1, 1, true, '2027-01-12T09:00:00Z'), at(2, 1, null, true)]
    expect(assignmentStatus(TYPES, late, DUE, after)).toBe('late')
  })
})
