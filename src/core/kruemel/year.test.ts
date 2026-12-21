import { describe, expect, it } from 'vitest'
import { assignmentOverview, type StudentAttempt } from './assignment'
import { yearRows } from './csv'
import { yearOverview, type YearAssignment, type YearProgress } from './year'

const now = new Date('2027-02-01T12:00:00Z')
const assignments: YearAssignment[] = [
  { id: 'h1', title: 'Brüche', releaseAt: '2027-01-01T08:00:00Z', dueAt: '2027-01-08T08:00:00Z' },
  { id: 'h2', title: 'Terme', releaseAt: '2027-01-10T08:00:00Z', dueAt: '2027-01-17T08:00:00Z' },
  {
    id: 'h3',
    title: 'Gleichungen',
    releaseAt: '2027-01-30T08:00:00Z',
    dueAt: '2027-02-06T08:00:00Z',
  },
]
const students = [
  { id: 'carl', name: 'Carl', active: true },
  { id: 'alan', name: 'Alan', active: true },
  { id: 'alt', name: 'Alt', active: false },
  { id: 'weg', name: 'Weg', active: false },
]
const progress: YearProgress[] = [
  {
    assignmentId: 'h1',
    studentId: 'carl',
    finishedAt: '2027-01-07T10:00:00Z',
    late: false,
    score: 1,
  },
  {
    assignmentId: 'h2',
    studentId: 'carl',
    finishedAt: '2027-01-18T10:00:00Z',
    late: true,
    score: 0.5,
  },
  { assignmentId: 'h3', studentId: 'carl', finishedAt: null, late: false, score: 0.25 },
  { assignmentId: 'h1', studentId: 'alan', finishedAt: null, late: false, score: 0.5 },
  {
    assignmentId: 'h1',
    studentId: 'alt',
    finishedAt: '2027-01-02T10:00:00Z',
    late: false,
    score: 1,
  },
]

describe('yearOverview', () => {
  const rows = yearOverview(assignments, students, progress, now)

  it('Kinder: aktive und ehemalige mit Abgaben, nach Namen sortiert', () => {
    expect(rows.map((r) => r.student.name)).toEqual(['Alan', 'Alt', 'Carl'])
  })

  it('Status, Zählungen und Durchschnitt', () => {
    const carl = rows.find((r) => r.student.id === 'carl')!
    expect(carl.cells.map((c) => c.status)).toEqual(['done', 'late', 'started'])
    expect([carl.done, carl.late, carl.missing, carl.open]).toEqual([1, 1, 0, 1])
    // laufende, unfertige Hausaufgabe zählt noch nicht
    expect(carl.average).toBe(0.75)
    const alan = rows.find((r) => r.student.id === 'alan')!
    expect(alan.cells.map((c) => c.status)).toEqual(['incomplete', 'missing', 'missing'])
    expect([alan.done, alan.late, alan.missing, alan.open]).toEqual([0, 0, 2, 1])
    expect(alan.average).toBe(0.25)
  })

  it('stimmt mit der Einzelübersicht überein', () => {
    const types = ['truefalse', 'slide']
    const attempts: StudentAttempt[] = [
      {
        studentId: 'carl',
        questionIndex: 0,
        attempt: 1,
        correctness: 0,
        closed: false,
        createdAt: '2027-01-12T10:00:00Z',
      },
      {
        studentId: 'carl',
        questionIndex: 0,
        attempt: 2,
        correctness: 1,
        closed: true,
        createdAt: '2027-01-18T10:00:00Z',
      },
      {
        studentId: 'alan',
        questionIndex: 0,
        attempt: 1,
        correctness: 0,
        closed: false,
        createdAt: '2027-01-12T10:00:00Z',
      },
    ]
    const single = assignmentOverview(types, assignments[1].dueAt, students, attempts, now)
    // Fortschritt so, wie ihn die Datenbank aus denselben Versuchen führt
    const fromDb: YearProgress[] = single
      .filter((r) => r.score !== null)
      .map((r) => ({
        assignmentId: 'h2',
        studentId: r.student.id,
        finishedAt: r.finishedAt,
        late: r.status === 'late',
        score: r.score ?? 0,
      }))
    const year = yearOverview([assignments[1]], students, fromDb, now)
    for (const r of single) {
      const y = year.find((x) => x.student.id === r.student.id)!
      expect([y.cells[0].status, y.cells[0].score]).toEqual([r.status, r.score])
    }
  })

  it('CSV', () => {
    const csv = yearRows(assignments, rows)
    expect(csv[0].slice(0, 9)).toEqual([
      'Name',
      'In Kursliste',
      'Erledigt',
      'Verspätet',
      'Fehlt',
      'Offen',
      '⌀ Ergebnis (%)',
      'Brüche (Frist 08.01.27) Status',
      'Brüche (Frist 08.01.27) Ergebnis (%)',
    ])
    expect(csv[3]).toEqual([
      'Carl',
      'ja',
      1,
      1,
      0,
      1,
      75,
      'erledigt',
      100,
      'verspätet',
      50,
      'angefangen',
      25,
    ])
  })
})
