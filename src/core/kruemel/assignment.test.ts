import { describe, expect, it } from 'vitest'
import type { BaseQuestion } from '../types'
import { getLogicFor } from '../../questions/logicRegistry'
import {
  assignmentEditRules,
  assignmentOverview,
  assignmentPhase,
  assignmentSnapshot,
  defaultDueAt,
  fromLocalInput,
  overviewStats,
  toLocalInput,
  validateAssignment,
  type StudentAttempt,
} from './assignment'

const questions = [
  {
    id: 'q1',
    type: 'mc',
    prompt: 'Welche?',
    multi: false,
    explanation: 'geheim',
    options: [
      { id: 'a', text: 'A', correct: true },
      { id: 'b', text: 'B', correct: false, feedback: 'Fehler' },
    ],
  },
  { id: 'q2', type: 'truefalse', prompt: 'Stimmt?', correct: false },
  { id: 'q3', type: 'slide', prompt: 'Merke' },
] as unknown as BaseQuestion[]

describe('Schnappschuss', () => {
  it('öffentlicher Teil ohne Lösung, Erklärung und Rückmeldung', () => {
    const snap = assignmentSnapshot(questions, getLogicFor)
    expect(snap.questions).toHaveLength(3)
    const text = JSON.stringify(snap.publicQuestions)
    expect(text).not.toContain('correct')
    expect(text).not.toContain('geheim')
    expect(text).not.toContain('Fehler')
    expect(snap.publicQuestions[0]).toMatchObject({ index: 0, type: 'mc', timeLimit: null })
  })
})

describe('Zeiten', () => {
  it('Frist in 7 Tagen um 8:00, Eingabefelder in Ortszeit', () => {
    const now = new Date(2027, 0, 5, 14, 37)
    expect(toLocalInput(defaultDueAt(now))).toBe('2027-01-12T08:00')
    expect(toLocalInput(now)).toBe('2027-01-05T14:37')
    expect(fromLocalInput('2027-01-05T14:37')?.getTime()).toBe(now.getTime())
    expect(fromLocalInput('')).toBeNull()
  })

  it('prüft Pflichtfelder und Reihenfolge', () => {
    const r = new Date(2027, 0, 5)
    expect(validateAssignment({ courseListId: 'c', title: 'HA', releaseAt: r, dueAt: r })).toEqual([
      'Die Abgabefrist muss nach der Freigabe liegen.',
    ])
    expect(
      validateAssignment({ courseListId: null, title: ' ', releaseAt: null, dueAt: null }),
    ).toHaveLength(4)
  })

  it('Phase geplant / läuft / abgelaufen', () => {
    const release = '2027-01-05T08:00:00Z'
    const due = '2027-01-12T08:00:00Z'
    expect(assignmentPhase(release, due, new Date('2027-01-04T00:00:00Z'))).toBe('planned')
    expect(assignmentPhase(release, due, new Date('2027-01-06T00:00:00Z'))).toBe('running')
    expect(assignmentPhase(release, due, new Date('2027-01-13T00:00:00Z'))).toBe('over')
  })
})

describe('Übersicht', () => {
  const t = (
    studentId: string,
    questionIndex: number,
    attempt: number,
    correctness: number,
    closed: boolean,
    createdAt = '2027-01-08T10:00:00Z',
  ): StudentAttempt => ({ studentId, questionIndex, attempt, correctness, closed, createdAt })
  const students = [
    { id: 'l', name: 'Albert E.', active: true },
    { id: 'a', name: 'Alan T.', active: true },
    { id: 't', name: 'Carl G.', active: true },
    { id: 'x', name: 'Weg', active: false },
  ]
  const attempts = [
    t('l', 0, 1, 1, true),
    t('l', 1, 1, 0, false),
    t('l', 1, 2, 1, true),
    t('a', 0, 1, 0, false),
  ]
  const rows = assignmentOverview(
    ['mc', 'truefalse', 'slide'],
    '2027-01-12T08:00:00Z',
    students,
    attempts,
    new Date('2027-01-09T00:00:00Z'),
  )

  it('Status, Ergebnis und Zellen je Kind; Ehemalige ohne Bearbeitung ausgeblendet', () => {
    expect(rows.map((r) => [r.student.name, r.status, r.score])).toEqual([
      ['Alan T.', 'started', 0],
      ['Albert E.', 'done', 1],
      ['Carl G.', 'missing', null],
    ])
    expect(rows[1].cells).toEqual([
      { kind: 'closed', attempts: 1, best: 1 },
      { kind: 'closed', attempts: 2, best: 1 },
      { kind: 'none' },
    ])
    expect(rows[0].cells[0]).toEqual({ kind: 'open', attempts: 1, best: 0 })
  })

  it('Kennzahlen', () => {
    expect(overviewStats(rows)).toEqual({ total: 3, finished: 1, started: 2, averageScore: 0.5 })
  })
})

describe('assignmentEditRules', () => {
  const now = new Date('2027-01-10T12:00:00Z')
  it('vor der Freigabe: alles änderbar', () => {
    expect(assignmentEditRules('2027-01-11T08:00:00Z', false, now)).toEqual({
      everything: true,
      release: true,
    })
  })
  it('nach der Freigabe: Freigabe nur, solange niemand angefangen hat', () => {
    expect(assignmentEditRules('2027-01-09T08:00:00Z', false, now)).toEqual({
      everything: false,
      release: true,
    })
    expect(assignmentEditRules('2027-01-09T08:00:00Z', true, now)).toEqual({
      everything: false,
      release: false,
    })
  })
})
