import { describe, expect, it } from 'vitest'
import { buildLeaderboard, computePoints } from './scoring'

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

  it('gleiche Punkte = gleicher Platz, Entfernte zählen nicht', () => {
    const board = buildLeaderboard(players, { showNames: true })
    expect(board.ranks).toEqual({ b: 1, a: 2, c: 2, d: 4 })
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
})
