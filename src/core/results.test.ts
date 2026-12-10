import { describe, expect, it } from 'vitest'
import { getLogicFor } from '../questions/logicRegistry'
import type { AnswerRow, PlayerRow, TeamRow } from './backend'
import { personRows, summaryRows, toCsv } from './csv'
import { buildResults, levelFor } from './results'
import type { BaseQuestion } from './types'

const questions = [
  {
    id: 'q1',
    type: 'mc',
    prompt: 'Grenzverhalten?',
    tags: ['Grenzverhalten'],
    multi: false,
    options: [
      { id: 'a', text: '+∞', correct: false, feedback: 'Vorzeichen beachten.' },
      { id: 'b', text: '−∞', correct: true },
      { id: 'c', text: '0', correct: false, feedback: 'Nie gegen 0.' },
    ],
  },
  { id: 'q2', type: 'slide', prompt: 'Merksatz' },
  { id: 'q3', type: 'truefalse', prompt: 'Symmetrisch?', tags: ['Symmetrie'], correct: true },
  {
    id: 'q4',
    type: 'poll',
    prompt: 'Wie sicher?',
    options: [
      { id: 'x', text: 'sehr' },
      { id: 'y', text: 'wenig' },
    ],
  },
] as unknown as BaseQuestion[]

function player(
  id: string,
  nickname: string,
  score: number,
  extra: Partial<PlayerRow> = {},
): PlayerRow {
  return {
    id,
    gameId: 'g',
    nickname,
    avatar: null,
    teamId: null,
    score,
    kicked: false,
    joinedAt: '',
    ...extra,
  }
}

let n = 0
function answer(
  playerId: string,
  questionIndex: number,
  payload: unknown,
  correctness: number | null,
  extra: Partial<AnswerRow> = {},
): AnswerRow {
  return {
    id: `a${++n}`,
    playerId,
    questionIndex,
    round: 1,
    payload,
    confidence: null,
    responseMs: 4000,
    correctness,
    points: correctness == null ? null : Math.round(1000 * correctness),
    feedback: null,
    ...extra,
  }
}

const teams: TeamRow[] = [
  { id: 't1', gameId: 'g', name: 'Füchse', color: 'red', icon: 'fox', sort: 0, score: 0 },
]
const players = [
  player('p1', 'Anna', 2000, { teamId: 't1' }),
  player('p2', 'Ben', 1000),
  player('p3', '=Hack', 0),
  player('p4', 'Weg', 500, { kicked: true }),
]
const answers = [
  answer('p1', 0, { selected: ['b'] }, 1),
  answer('p2', 0, { selected: ['a'] }, 0, { feedback: 'Vorzeichen beachten.' }),
  answer('p3', 0, { selected: ['a'] }, 0, { feedback: 'Vorzeichen beachten.' }),
  answer('p4', 0, { selected: ['c'] }, 0, { feedback: 'Nie gegen 0.' }),
  answer('p1', 2, { value: true }, 1),
  answer('p2', 2, { value: true }, 1, { responseMs: 2000 }),
  answer('p1', 3, { selected: ['x'] }, 0),
]

const results = buildResults({
  questions,
  players,
  teams,
  answers,
  settings: {},
  logicFor: getLogicFor,
})

describe('buildResults', () => {
  it('Fragen mit Antwortteil; Infofolie fehlt, Umfrage ohne Anteil richtig', () => {
    expect(results.questions.map((q) => q.index)).toEqual([0, 2, 3])
    expect(results.questions[2].share).toBeNull()
    expect(results.participants).toBe(3)
  })

  it('Anteil richtig über alle Teilnehmenden, entfernte Spieler zählen nicht', () => {
    const q1 = results.questions[0]
    expect(q1.answered).toBe(3)
    expect(q1.share).toBeCloseTo(1 / 3)
    expect(q1.fullyCorrect).toBeCloseTo(1 / 3)
    expect(q1.reveal.distribution.counts).toEqual({ a: 2, b: 1 })
    expect(q1.reveal.solution).toEqual(['b'])
  })

  it('häufigster Fehler aus den Rückmeldungen', () => {
    expect(results.questions[0].topMistake).toEqual({ text: 'Vorzeichen beachten.', count: 2 })
    expect(results.questions[1].topMistake).toBeNull()
  })

  it('keine Antwort zählt als falsch; ⌀ Zeit', () => {
    const q3 = results.questions[1]
    expect(q3.share).toBeCloseTo(2 / 3)
    expect(q3.avgResponseMs).toBe(3000)
  })

  it('Themen mit Ampel, schwächstes zuerst', () => {
    expect(results.tags).toEqual([
      { tag: 'Grenzverhalten', questions: 1, share: 1 / 3, level: 'low' },
      { tag: 'Symmetrie', questions: 1, share: 2 / 3, level: 'medium' },
    ])
    expect(levelFor(0.75)).toBe('good')
  })

  it('je Person nach Punkten sortiert, mit Team und Zellen', () => {
    expect(results.players.map((p) => p.player.nickname)).toEqual(['Anna', 'Ben', '=Hack'])
    const anna = results.players[0]
    expect(anna.team?.name).toBe('Füchse')
    expect(anna.correct).toBe(2)
    expect(anna.share).toBe(1)
    expect(anna.cells[1]).toBeNull()
    expect(anna.cells[3]).toEqual({ correctness: null, points: null, responseMs: 4000 })
    expect(results.players[2].cells[2]).toBeNull()
  })

  it('Neuabstimmung: letzte Runde zählt', () => {
    const r = buildResults({
      questions,
      players: [player('p1', 'Anna', 0)],
      teams: [],
      answers: [
        answer('p1', 0, { selected: ['a'] }, 0, { round: 1 }),
        answer('p1', 0, { selected: ['b'] }, 1, { round: 2 }),
      ],
      settings: {},
      logicFor: getLogicFor,
    })
    expect(r.questions[0].share).toBe(1)
  })
})

describe('CSV', () => {
  it('BOM, Semikolon, Dezimalkomma, Schutz vor Formeln', () => {
    const csv = toCsv([['a;b', 1.5, '=1+1', 'x"y', null]])
    expect(csv).toBe('﻿"a;b";1,5;\'=1+1;"x""y";\r\n')
  })

  it('je Person', () => {
    const rows = personRows(results)
    expect(rows[0]).toEqual([
      'Spitzname',
      'Team',
      'Punkte',
      'Richtig (Anzahl)',
      'Bewertete Fragen',
      'Richtig (%)',
      'F1 richtig (%)',
      'F1 Punkte',
      'F1 Zeit (s)',
      'F3 richtig (%)',
      'F3 Punkte',
      'F3 Zeit (s)',
    ])
    expect(rows[1]).toEqual(['Anna', 'Füchse', 2000, 2, 2, 100, 100, 1000, 4, 100, 1000, 4])
    expect(rows[3]).toEqual(['=Hack', null, 0, 0, 2, 0, 0, 0, 4, null, null, null])
    expect(toCsv(rows)).toContain("'=Hack")
  })

  it('ohne Punkte keine Punktespalten', () => {
    const r = buildResults({
      questions,
      players,
      teams,
      answers,
      settings: { scoring: false },
      logicFor: getLogicFor,
    })
    expect(personRows(r)[0]).not.toContain('Punkte')
  })

  it('zusammengefasst: Fragen und Themen', () => {
    const rows = summaryRows(results)
    expect(rows[1]).toEqual([
      1,
      'Multiple Choice',
      'Grenzverhalten?',
      'Grenzverhalten',
      3,
      3,
      33,
      4,
      'Vorzeichen beachten.',
      2,
    ])
    expect(rows.find((r) => r[0] === 'Symmetrie')).toEqual(['Symmetrie', 1, 67, 'teilweise'])
  })
})
