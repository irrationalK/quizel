import { describe, expect, it } from 'vitest'
import { buildLeaderboard, buildTeamBoard, computePoints, teamScore } from './scoring'

const on = { scoring: true, speedPoints: false, confidence: 'off' as const }
const fast = { ...on, speedPoints: true }

describe('computePoints', () => {
  it('ohne Schnelligkeit: Grundpunkte × correctness', () => {
    expect(
      computePoints({
        basePoints: 1000,
        correctness: 0.5,
        responseMs: 0,
        timeLimitMs: 30000,
        settings: on,
      }),
    ).toBe(500)
  })

  it('mit Schnelligkeit: sofort = voll, am Ende = halb', () => {
    const base = { basePoints: 1000, correctness: 1, timeLimitMs: 30000, settings: fast }
    expect(computePoints({ ...base, responseMs: 0 })).toBe(1000)
    expect(computePoints({ ...base, responseMs: 15000 })).toBe(750)
    expect(computePoints({ ...base, responseMs: 30000 })).toBe(500)
    // Toleranz nach Ablauf: nie weniger als die Hälfte
    expect(computePoints({ ...base, responseMs: 31000 })).toBe(500)
  })

  it('rundet auf ganze Zahlen', () => {
    expect(
      computePoints({
        basePoints: 1000,
        correctness: 1 / 3,
        responseMs: 0,
        timeLimitMs: null,
        settings: on,
      }),
    ).toBe(333)
  })

  it('Punkte aus: immer 0', () => {
    expect(
      computePoints({
        basePoints: 1000,
        correctness: 1,
        responseMs: 0,
        timeLimitMs: 1,
        settings: { ...on, scoring: false },
      }),
    ).toBe(0)
  })

  it('Einsatz: richtig × Einsatz/2, falsch − Grundpunkte × (Einsatz − 1)/4', () => {
    const stake = { ...on, confidence: 'stake' as const }
    const base = { basePoints: 1000, responseMs: 0, timeLimitMs: null, settings: stake }
    expect(computePoints({ ...base, correctness: 1, stake: 1 })).toBe(500)
    expect(computePoints({ ...base, correctness: 1, stake: 3 })).toBe(1500)
    expect(computePoints({ ...base, correctness: 0, stake: 1 })).toBe(0)
    expect(computePoints({ ...base, correctness: 0, stake: 2 })).toBe(-250)
    expect(computePoints({ ...base, correctness: 0, stake: 3 })).toBe(-500)
  })

  it('ignoriert ungültige correctness', () => {
    expect(
      computePoints({
        basePoints: 1000,
        correctness: NaN,
        responseMs: 0,
        timeLimitMs: null,
        settings: on,
      }),
    ).toBe(0)
    expect(
      computePoints({
        basePoints: 1000,
        correctness: 2,
        responseMs: 0,
        timeLimitMs: null,
        settings: on,
      }),
    ).toBe(1000)
  })
})

describe('buildLeaderboard', () => {
  const players = [
    { id: 'a', nickname: 'Anna', score: 900 },
    { id: 'b', nickname: 'Ben', score: 1200 },
    { id: 'c', nickname: 'Cleo', score: 900 },
    { id: 'd', nickname: 'Dana', score: 300 },
    { id: 'e', nickname: 'Emil', score: 5000, kicked: true },
  ]

  it('gleiche Punkte = gleicher Platz ohne Lücke danach, Entfernte zählen nicht', () => {
    const board = buildLeaderboard(players, { showNames: true })
    expect(board.ranks).toEqual({ b: 1, a: 2, c: 2, d: 3 })
    expect(board.top.map((e) => e.nickname)).toEqual(['Ben', 'Anna', 'Cleo', 'Dana'])
    expect(board.playerCount).toBe(4)
  })

  it('ohne Namen: keine Top-Liste, aber Plätze für die Geräte', () => {
    const board = buildLeaderboard(players, { showNames: false })
    expect(board.top).toEqual([])
    expect(board.ranks.b).toBe(1)
  })

  it('begrenzt die Top-Liste', () => {
    expect(buildLeaderboard(players, { showNames: true, topN: 2 }).top).toHaveLength(2)
  })

  it('am Ende stehen alle mit Platz 1–3 in der Liste, auch über topN hinaus', () => {
    const many = [
      { id: 'a', nickname: 'A', score: 500 },
      { id: 'b', nickname: 'B', score: 500 },
      { id: 'c', nickname: 'C', score: 400 },
      { id: 'd', nickname: 'D', score: 400 },
      { id: 'e', nickname: 'E', score: 300 },
      { id: 'f', nickname: 'F', score: 300 },
      { id: 'g', nickname: 'G', score: 200 },
    ]
    const board = buildLeaderboard(many, { showNames: true, topN: 2, final: true })
    expect(board.top.map((e) => [e.nickname, e.rank])).toEqual([
      ['A', 1],
      ['B', 1],
      ['C', 2],
      ['D', 2],
      ['E', 3],
      ['F', 3],
    ])
    expect(board.ranks.g).toBe(4)
  })
})

describe('Teampunkte', () => {
  it('Durchschnitt gerundet bzw. Summe, leeres Team 0', () => {
    expect(teamScore([1000, 500, 0], 'avg')).toBe(500)
    expect(teamScore([1000, 501], 'avg')).toBe(751)
    expect(teamScore([1000, 501], 'sum')).toBe(1501)
    expect(teamScore([], 'avg')).toBe(0)
  })

  const teams = [
    { id: 'a', name: 'Füchse', color: 'red', icon: 'fox', sort: 0 },
    { id: 'b', name: 'Wale', color: 'blue', icon: 'whale', sort: 1 },
    { id: 'c', name: 'Küken', color: 'yellow', icon: 'chick', sort: 2 },
  ]
  const players = [
    { id: '1', nickname: 'A', score: 1000, teamId: 'a' },
    { id: '2', nickname: 'B', score: 0, teamId: 'a' },
    { id: '3', nickname: 'C', score: 600, teamId: 'b' },
    { id: '4', nickname: 'D', score: 4000, teamId: 'b', kicked: true },
    { id: '5', nickname: 'E', score: 9000, teamId: null },
  ]

  it('Team-Rangliste nach Durchschnitt, Entfernte und Teamlose zählen nicht', () => {
    const board = buildTeamBoard(teams, players, 'avg')
    expect(board.map((t) => [t.name, t.rank, t.score, t.size])).toEqual([
      ['Wale', 1, 600, 1],
      ['Füchse', 2, 500, 2],
      ['Küken', 3, 0, 0],
    ])
  })

  it('Summe und gleicher Platz bei Gleichstand (Reihenfolge nach Team-Nr.)', () => {
    const board = buildTeamBoard(
      teams,
      [...players, { id: '6', nickname: 'F', score: 400, teamId: 'b' }],
      'sum',
    )
    expect(board.map((t) => [t.name, t.rank, t.score])).toEqual([
      ['Füchse', 1, 1000],
      ['Wale', 1, 1000],
      ['Küken', 2, 0],
    ])
  })
})

describe('Rangliste mit vorherigem Stand', () => {
  const players = [1, 2, 3, 4, 5, 6].map((n) => ({
    id: `p${n}`,
    nickname: `P${n}`,
    score: n * 100,
    teamId: n % 2 ? 'a' : 'b',
  }))
  // vorher: P1 vorne, P6 hinten (umgekehrte Reihenfolge)
  const previous = Object.fromEntries(players.map((p) => [p.id, 700 - p.score]))

  it('Top-Liste enthält neue Top 5 und alle, die vorher in den Top 5 waren', () => {
    const board = buildLeaderboard(players, { showNames: true, previous })
    expect(board.top.map((e) => e.nickname)).toEqual(['P6', 'P5', 'P4', 'P3', 'P2', 'P1'])
    const p1 = board.top.find((e) => e.playerId === 'p1')
    expect(p1).toMatchObject({ rank: 6, previousRank: 1, previousScore: 600, score: 100 })
  })

  it('ohne vorherigen Stand weiterhin genau 5', () => {
    expect(buildLeaderboard(players, { showNames: true }).top).toHaveLength(5)
  })

  it('Teams mit vorherigem Stand und Platz', () => {
    const teams = [
      { id: 'a', name: 'A', color: null, icon: null, sort: 0 },
      { id: 'b', name: 'B', color: null, icon: null, sort: 1 },
    ]
    const board = buildTeamBoard(teams, players, 'sum', previous)
    expect(board.map((t) => [t.name, t.rank, t.score, t.previousRank, t.previousScore])).toEqual([
      ['B', 1, 1200, 2, 900],
      ['A', 2, 900, 1, 1200],
    ])
  })
})
