import { describe, expect, it } from 'vitest'
import { seededShuffle } from './shuffle'

describe('seededShuffle', () => {
  const items = ['a', 'b', 'c', 'd', 'e', 'f']
  it('ohne Seed unverändert', () => {
    expect(seededShuffle(items, null)).toEqual(items)
  })
  it('gleicher Seed, gleiche Reihenfolge; alle Elemente bleiben erhalten', () => {
    const a = seededShuffle(items, 'spieler-1:q1')
    expect(seededShuffle(items, 'spieler-1:q1')).toEqual(a)
    expect([...a].sort()).toEqual(items)
  })
  it('verschiedene Seeds mischen verschieden', () => {
    const orders = new Set(
      Array.from({ length: 20 }, (_, i) => seededShuffle(items, `s${i}`).join('')),
    )
    expect(orders.size).toBeGreaterThan(5)
  })
})
