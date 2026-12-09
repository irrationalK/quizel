import { describe, expect, it } from 'vitest'
import { categorizeCheck } from './check'
import { categorizeLogic } from './logic'
import { categorizePublicPart } from './publicPart'
import { categorizeSchema } from './schema'

const q = categorizeSchema.parse({
  id: 'c',
  type: 'categorize',
  prompt: 'Sortiere nach Symmetrie.',
  categories: [
    { id: 'achse', label: 'achsensymmetrisch' },
    { id: 'punkt', label: 'punktsymmetrisch' },
    { id: 'keine', label: 'keine' },
  ],
  items: [
    { id: 'i1', content: { text: '$x^2$' }, category: 'achse' },
    { id: 'i2', content: { text: '$x^4 + 1$' }, category: 'achse' },
    { id: 'i3', content: { text: '$x^3$' }, category: 'punkt' },
    { id: 'i4', content: { text: '$x^2 + x$' }, category: 'keine' },
  ],
})

describe('categorize', () => {
  it('publicPart ohne Kategorie, Reihenfolge nach Inhalt', () => {
    const pub = categorizePublicPart(q)
    expect(JSON.stringify(pub)).not.toContain('"category"')
    expect(pub.items.map((i) => i.id)).toEqual(['i4', 'i1', 'i3', 'i2'])
  })

  it('Anteil richtig einsortierter Elemente, fehlende zählen falsch', () => {
    const all = { i1: 'achse', i2: 'achse', i3: 'punkt', i4: 'keine' }
    expect(categorizeCheck(q, { assignment: all })).toEqual({ correctness: 1 })
    expect(categorizeCheck(q, { assignment: { ...all, i4: 'punkt' } }).correctness).toBe(0.75)
    expect(categorizeCheck(q, { assignment: { i1: 'achse' } }).correctness).toBe(0.25)
    expect(categorizeCheck(q, { assignment: { x: 'achse' } }).correctness).toBe(0)
  })

  it('unbekannte Kategorie im Quiz wird abgelehnt', () => {
    const r = categorizeSchema.safeParse({
      ...q,
      items: [...q.items.slice(0, 3), { id: 'i4', content: { text: 'a' }, category: 'gibtsnicht' }],
    })
    expect(r.success).toBe(false)
  })

  it('Verteilung je Element und Kategorie, unbekannte ignoriert', () => {
    expect(
      categorizeLogic.distributionKeys(
        { assignment: { i1: 'achse', i3: 'xyz' } },
        categorizePublicPart(q),
      ),
    ).toEqual(['i1:achse'])
  })

  it('simulierte Fehlantworten sind nicht ganz richtig', () => {
    for (let i = 0; i < 20; i++) {
      expect(
        categorizeCheck(q, categorizeLogic.sampleAnswer(q, false, Math.random)).correctness,
      ).toBeLessThan(1)
    }
  })
})
