import { describe, expect, it } from 'vitest'
import { orderCheck, orderKeys } from './check'
import { orderLogic } from './logic'
import { orderPublicPart } from './publicPart'
import { orderSchema } from './schema'

const q = orderSchema.parse({
  id: 'q-order',
  type: 'order',
  prompt: 'Ordne die Schritte der Nullstellenberechnung.',
  items: [
    { id: 'a', text: '$f(x)=0$ setzen' },
    { id: 'b', text: '$x$ ausklammern' },
    { id: 'c', text: 'Satz vom Nullprodukt' },
    { id: 'd', text: 'Lösungen angeben' },
  ],
})

function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

describe('order: Prüfung', () => {
  it('alles oder nichts', () => {
    expect(orderCheck(q, { order: ['a', 'b', 'c', 'd'] }).correctness).toBe(1)
    expect(orderCheck(q, { order: ['a', 'c', 'b', 'd'] }).correctness).toBe(0)
  })

  it('mit partial: Anteil richtiger Positionen', () => {
    const p = { ...q, partial: true }
    expect(orderCheck(p, { order: ['a', 'c', 'b', 'd'] }).correctness).toBe(0.5)
    expect(orderCheck(p, { order: ['d', 'c', 'b', 'a'] }).correctness).toBe(0)
  })

  it('wertet unvollständige oder doppelte Antworten mit 0', () => {
    const p = { ...q, partial: true }
    expect(orderCheck(p, { order: ['a', 'b', 'c'] }).correctness).toBe(0)
    expect(orderCheck(p, { order: ['a', 'a', 'c', 'd'] }).correctness).toBe(0)
    expect(orderCheck(p, { order: ['a', 'b', 'c', 'x'] }).correctness).toBe(0)
  })
})

describe('order: publicPart', () => {
  it('liefert nie die richtige Reihenfolge und keine Lösung', () => {
    for (let n = 2; n <= 8; n++) {
      for (const id of ['x', 'y', 'z', 'q1', 'q2']) {
        const items = Array.from({ length: n }, (_, i) => ({ id: `i${i}`, text: `${i}` }))
        const pub = orderPublicPart({ ...q, id, items })
        expect(pub.items.map((it) => it.id)).not.toEqual(items.map((it) => it.id))
        expect([...pub.items].sort((a, b) => a.id.localeCompare(b.id))).toEqual(
          [...items].sort((a, b) => a.id.localeCompare(b.id)),
        )
      }
    }
    expect(JSON.stringify(orderPublicPart({ ...q, partial: true }))).not.toMatch(/partial/)
  })

  it('mischt stabil', () => {
    expect(orderPublicPart(q)).toEqual(orderPublicPart(q))
  })
})

describe('order: Verteilung und Simulation', () => {
  it('zählt Reihenfolge und Positionen', () => {
    expect(orderKeys({ order: ['b', 'a'] })).toEqual(['seq:b,a', 'pos:0:b', 'pos:1:a'])
    expect(orderLogic.distributionKeys({ order: ['a'] }, orderPublicPart(q))).toEqual([])
  })

  it('erzeugt richtige und falsche Beispielantworten', () => {
    const random = seeded(5)
    for (let i = 0; i < 10; i++) {
      expect(orderCheck(q, orderLogic.sampleAnswer(q, true, random)).correctness).toBe(1)
      expect(orderCheck(q, orderLogic.sampleAnswer(q, false, random)).correctness).toBe(0)
      const r = orderLogic.randomAnswer(orderPublicPart(q), random)
      expect(orderLogic.answerSchema.safeParse(r).success).toBe(true)
    }
  })
})
