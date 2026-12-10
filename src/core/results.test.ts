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
    autoSubmitted: false,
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
    expect(anna.cells[3]).toEqual({
      correctness: null,
      points: null,
      responseMs: 4000,
      confidence: null,
      autoSubmitted: false,
    })
    expect(results.players[2].cells[2]).toBeNull()
  })

  it('Teamrunde: Diagnose aus Runde 1, Runde 2 und Wechsel je Team', () => {
    const fox: TeamRow = {
      id: 't1',
      gameId: 'g',
      name: 'Füchse',
      color: null,
      icon: null,
      sort: 0,
      score: 0,
    }
    const owl: TeamRow = {
      id: 't2',
      gameId: 'g',
      name: 'Eulen',
      color: null,
      icon: null,
      sort: 1,
      score: 0,
    }
    const ps = [
      player('p1', 'Anna', 1000, { teamId: 't1' }),
      player('p2', 'Ben', 1000, { teamId: 't1' }),
      player('p3', 'Cleo', 0, { teamId: 't2' }),
    ]
    const r = buildResults({
      questions,
      players: ps,
      teams: [fox, owl],
      answers: [
        // Anna: falsch → richtig, Ben: richtig → richtig, Cleo: richtig → falsch
        answer('p1', 0, { selected: ['a'] }, 0, { points: 0, feedback: 'Vorzeichen beachten.' }),
        answer('p1', 0, { selected: ['b'] }, 1, { round: 2 }),
        answer('p2', 0, { selected: ['b'] }, 1, { points: 0 }),
        answer('p2', 0, { selected: ['b'] }, 1, { round: 2 }),
        answer('p3', 0, { selected: ['b'] }, 1, { points: 0 }),
        answer('p3', 0, { selected: ['c'] }, 0, { round: 2 }),
      ],
      settings: { teamRound: true },
      logicFor: getLogicFor,
    })
    expect(r.teamRound).toBe(true)
    const q = r.questions[0]
    expect(q.share).toBeCloseTo(2 / 3)
    expect(q.round2).toMatchObject({ answered: 3, improved: 1, worsened: 1 })
    expect(q.round2?.share).toBeCloseTo(2 / 3)
    expect(q.topMistake).toEqual({ text: 'Vorzeichen beachten.', count: 1 })
    // Auflösung: Runde 2 mit Runde 1 zum Vergleich
    expect(q.reveal.distribution.counts).toEqual({ b: 2, c: 1 })
    expect(q.reveal.round1?.distribution.counts).toEqual({ a: 1, b: 2 })
    expect(r.tags.find((t) => t.tag === 'Grenzverhalten')?.share).toBeCloseTo(2 / 3)
    expect(r.teams).toEqual([
      { team: fox, members: 2, improved: 1, worsened: 0 },
      { team: owl, members: 1, improved: 0, worsened: 1 },
    ])
    const anna = r.players.find((p) => p.player.id === 'p1')!
    expect(anna.cells[0]).toMatchObject({ correctness: 0, correctness2: 1, points: 1000 })
    const rows = summaryRows(r)
    expect(rows[0]).toContain('Richtig Runde 2 (%)')
    expect(rows.find((row) => row[0] === 'Füchse')).toEqual(['Füchse', 2, 1, 0])
    expect(personRows(r)[0]).toContain('F1 Runde 2 richtig (%)')
  })

  it('Sicherheitsabfrage: Matrix und „falsch, aber sicher“', () => {
    const r = buildResults({
      questions,
      players,
      teams,
      answers: [
        answer('p1', 0, { selected: ['a'] }, 0, { confidence: 1 }),
        answer('p2', 0, { selected: ['b'] }, 1, { confidence: 1 }),
        answer('p3', 0, { selected: ['c'] }, 0, { confidence: 3 }),
        answer('p1', 3, { selected: ['x'] }, 0, { confidence: 1 }), // Umfrage zählt nicht
      ],
      settings: { confidence: 'ask' },
      logicFor: getLogicFor,
    })
    expect(r.questions[0].sureWrong).toBe(1)
    expect(r.confidence).toEqual([
      { kind: 'correct', counts: [1, 0, 0] },
      { kind: 'partial', counts: [0, 0, 0] },
      { kind: 'wrong', counts: [1, 0, 1] },
    ])
    expect(summaryRows(r)[0]).toContain('Falsch, aber sicher')
    expect(personRows(r)[0]).toContain('F1 Sicherheit')
  })

  it('nicht abgeschickt: letzter Stand gekennzeichnet, auch im CSV', () => {
    const r = buildResults({
      questions,
      players,
      teams,
      answers: [
        answer('p1', 0, { selected: ['b'] }, 1, { autoSubmitted: true }),
        answer('p2', 0, { selected: ['a'] }, 0),
      ],
      settings: {},
      logicFor: getLogicFor,
    })
    expect(r.autoSubmitted).toBe(true)
    const anna = r.players.find((p) => p.player.id === 'p1')!
    expect(anna.cells[0]?.autoSubmitted).toBe(true)
    const rows = personRows(r)
    const col = rows[0].indexOf('F1 automatisch übernommen')
    expect(col).toBeGreaterThan(0)
    expect(rows.find((row) => row[0] === 'Anna')?.[col]).toBe('ja')
    expect(rows.find((row) => row[0] === 'Ben')?.[col]).toBeNull()
    // ohne übernommene Antworten keine Spalte
    expect(results.autoSubmitted).toBe(false)
    expect(personRows(results)[0].some((h) => String(h).includes('automatisch'))).toBe(false)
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
