import { describe, expect, it } from 'vitest'
import { getLogicFor } from '../../questions/logicRegistry'
import type { BaseQuestion } from '../types'
import { assignmentOverview } from './assignment'
import { assignmentStudentRows, assignmentSummaryRows } from './csv'
import { assignmentStats, type DetailAttempt } from './stats'

const questions = [
  { id: 'q1', type: 'truefalse', prompt: 'Halb > Drittel?', correct: true, tags: ['Vergleichen'] },
  {
    id: 'q2',
    type: 'mc',
    prompt: '1/2 + 1/4?',
    multi: false,
    tags: ['Addieren'],
    options: [
      { id: 'a', text: '2/6', correct: false, feedback: 'Nenner nicht addieren!' },
      { id: 'b', text: '3/4', correct: true },
    ],
  },
  { id: 'q3', type: 'slide', prompt: 'Merke' },
  { id: 'q4', type: 'poll', prompt: 'Sicher?', options: [{ id: 's', text: 'ja' }] },
] as unknown as BaseQuestion[]

const students = [
  { id: 'albert', name: 'Albert', active: true },
  { id: 'carl', name: 'Carl', active: true },
  { id: 'alan', name: 'Alan', active: true },
  { id: 'alt', name: 'Alt', active: false },
]

function attempt(
  studentId: string,
  questionIndex: number,
  n: number,
  payload: unknown,
  correctness: number | null,
  feedback: string | null = null,
): DetailAttempt {
  return {
    studentId,
    questionIndex,
    attempt: n,
    payload,
    correctness,
    feedback,
    closed: n === 2 || correctness === null || correctness >= 1,
    createdAt: '2027-01-10T10:00:00Z',
  }
}

const attempts = [
  attempt('albert', 0, 1, { value: true }, 1),
  attempt('albert', 1, 1, { selected: ['a'] }, 0, 'Nenner nicht addieren!'),
  attempt('albert', 1, 2, { selected: ['b'] }, 1),
  attempt('albert', 3, 1, { selected: ['s'] }, null),
  attempt('carl', 0, 1, { value: false }, 0),
  attempt('carl', 0, 2, { value: false }, 0),
  attempt('carl', 1, 1, { selected: ['a'] }, 0, 'Nenner nicht addieren!'),
  attempt('carl', 1, 2, { selected: ['a'] }, 0, 'Nenner nicht addieren!'),
  // nicht mehr in der Liste, ohne Abgaben: zählt nicht
  attempt('fremd', 0, 1, { value: true }, 1),
]

describe('assignmentStats', () => {
  const overview = assignmentOverview(
    questions.map((q) => q.type),
    '2027-01-12T08:00:00Z',
    students,
    attempts,
    new Date('2027-01-11T00:00:00Z'),
  )
  const stats = assignmentStats({
    questions,
    students: overview.map((r) => r.student),
    attempts,
    logicFor: getLogicFor,
  })

  it('zählt aktive Kinder und Kinder mit Abgaben', () => {
    expect(stats.participants).toBe(3)
    expect(stats.questions.map((s) => s.index)).toEqual([0, 1, 3])
  })

  it('je Frage: 1. Versuch, gesamt, verbessert, häufigster Fehler', () => {
    const q2 = stats.questions[1]
    expect(q2.answered).toBe(2)
    expect(q2.firstShare).toBe(0)
    expect(q2.bestShare).toBeCloseTo(1 / 3)
    expect(q2.secondTries).toBe(2)
    expect(q2.improved).toBe(1)
    expect(q2.topMistake).toEqual({ text: 'Nenner nicht addieren!', count: 3 })
    // Verteilung: letzte Versuche, zum Vergleich die ersten
    expect(q2.reveal.distribution.counts).toEqual({ a: 1, b: 1 })
    expect(q2.reveal.round1?.distribution.counts).toEqual({ a: 2 })
  })

  it('Umfrage ohne Wertung, ohne Vergleich', () => {
    const poll = stats.questions[2]
    expect(poll.scored).toBe(false)
    expect(poll.bestShare).toBeNull()
    expect(poll.reveal.round1).toBeUndefined()
  })

  it('Themen nach bestem Versuch, schwächstes zuerst', () => {
    expect(stats.tags.map((t) => [t.tag, Math.round(t.share * 100), t.level])).toEqual([
      ['Addieren', 33, 'low'],
      ['Vergleichen', 33, 'low'],
    ])
    expect(stats.share).toBeCloseTo(1 / 3)
  })

  it('CSV Übersicht und je Kind', () => {
    const summary = assignmentSummaryRows(stats)
    expect(summary[2]).toEqual([
      2,
      'Multiple Choice',
      '1/2 + 1/4?',
      'Addieren',
      2,
      3,
      0,
      33,
      2,
      1,
      'Nenner nicht addieren!',
      3,
    ])
    const rows = assignmentStudentRows(
      questions.map((q) => q.type),
      overview,
    )
    expect(rows[0]).toEqual([
      'Name',
      'Status',
      'Ergebnis (%)',
      'Abschluss',
      'Verspätet',
      'In Kursliste',
      'F1 richtig (%)',
      'F1 Versuche',
      'F2 richtig (%)',
      'F2 Versuche',
    ])
    const albert = rows.find((r) => r[0] === 'Albert')!
    expect(albert.slice(0, 3)).toEqual(['Albert', 'erledigt', 100])
    expect(albert.slice(6)).toEqual([100, 1, 100, 2])
    const alan = rows.find((r) => r[0] === 'Alan')!
    expect(alan.slice(1, 3)).toEqual(['fehlt', null])
    expect(alan.slice(6)).toEqual([null, 0, null, 0])
  })
})
