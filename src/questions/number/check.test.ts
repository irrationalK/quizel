import { describe, expect, it } from 'vitest'
import { answerKey, checkValues, numberCheck } from './check'
import { numberLogic } from './logic'
import { numberPublicPart } from './publicPart'
import { numberSchema, type NumberAnswer } from './schema'

const roots = numberSchema.parse({
  id: 'q1',
  type: 'number',
  prompt: 'Nullstellen von $x^3-4x$',
  fields: [{ label: 'x₁' }, { label: 'x₂' }, { label: 'x₃' }],
  solution: [-2, 0, 2],
  unordered: true,
})

const point = numberSchema.parse({
  id: 'q2',
  type: 'number',
  prompt: 'Tiefpunkt',
  fields: [{ label: 'T', kind: 'point' }],
  solution: [[1, -1]],
  tolerance: 0.05,
})

const none = numberSchema.parse({
  id: 'q3',
  type: 'number',
  prompt: 'Nullstellen von $x^2+1$',
  fields: [{ label: 'x₁' }, { label: 'x₂' }],
  solution: [],
  allowNone: true,
})

const v = (...values: (number | null)[]): NumberAnswer => ({ values })

/** kleiner, reproduzierbarer Zufallsgenerator für Tests */
function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

describe('number: Prüfung', () => {
  it('vergleicht ungeordnet als Multimenge', () => {
    expect(numberCheck(roots, { values: [2, -2, 0] }).correctness).toBe(1)
    expect(numberCheck(roots, { values: [0, 0, 0] }).correctness).toBeCloseTo(1 / 3)
    expect(numberCheck(roots, { values: [2, 2, null] }).correctness).toBeCloseTo(1 / 3)
    expect(numberCheck(roots, { values: [-2, 0, null] }).correctness).toBeCloseTo(2 / 3)
  })

  it('beachtet doppelte Lösungen', () => {
    const sol = { values: [2, 2], tolerance: 0.01, unordered: true }
    expect(checkValues(sol, v(2, 2))).toBe(1)
    expect(checkValues(sol, v(2, 3))).toBe(0.5)
  })

  it('vergleicht geordnet feldweise', () => {
    const sol = { values: [1, 2], tolerance: 0.01, unordered: false }
    expect(checkValues(sol, v(1, 2))).toBe(1)
    expect(checkValues(sol, v(2, 1))).toBe(0)
    expect(checkValues(sol, v(1, null))).toBe(0.5)
  })

  it('nutzt die Toleranz (Rand eingeschlossen)', () => {
    expect(numberCheck(point, { values: [[1.05, -0.95]] }).correctness).toBe(1)
    expect(numberCheck(point, { values: [[1.06, -1]] }).correctness).toBe(0)
    const sol = { values: [0.3], tolerance: 0.01, unordered: false }
    expect(checkValues(sol, v(0.1 + 0.2))).toBe(1)
    expect(checkValues(sol, v(0.31))).toBe(1)
    expect(checkValues(sol, v(0.32))).toBe(0)
  })

  it('verwechselt Zahl und Punkt nicht', () => {
    expect(numberCheck(point, { values: [1] }).correctness).toBe(0)
  })

  it('bewertet „keine Lösung“', () => {
    expect(numberCheck(none, { none: true }).correctness).toBe(1)
    expect(numberCheck(none, { values: [1, -1] }).correctness).toBe(0)
    expect(numberCheck(roots, { none: true }).correctness).toBe(0)
  })
})

describe('number: Schema', () => {
  const base = { id: 'x', type: 'number', prompt: '?' }
  it('verlangt passende Lösungen', () => {
    expect(
      numberSchema.safeParse({ ...base, fields: [{ label: 'x' }], solution: [] }).success,
    ).toBe(false)
    expect(
      numberSchema.safeParse({ ...base, fields: [{ label: 'x' }], solution: [1, 2] }).success,
    ).toBe(false)
    expect(
      numberSchema.safeParse({ ...base, fields: [{ label: 'P', kind: 'point' }], solution: [1] })
        .success,
    ).toBe(false)
    expect(
      numberSchema.safeParse({ ...base, fields: [{ label: 'x' }], solution: [[1, 2]] }).success,
    ).toBe(false)
  })
})

describe('number: publicPart', () => {
  it('verrät weder Lösung noch Toleranz', () => {
    const data = numberPublicPart(point)
    expect(data).toEqual({
      fields: [{ label: 'T', kind: 'point' }],
      unordered: false,
      allowNone: false,
    })
    expect(JSON.stringify(numberPublicPart(roots))).not.toMatch(/-2|solution|tolerance/)
  })
})

describe('number: Verteilung und Simulation', () => {
  it('fasst gleiche Antworten zusammen', () => {
    expect(answerKey({ values: [2, -2, 0] }, true)).toBe(answerKey({ values: [0, 2, -2] }, true))
    expect(answerKey({ values: [0.5] }, false)).toBe('0,5')
    expect(answerKey({ values: [[2, -1]] }, false)).toBe('(2 | −1)')
    expect(answerKey({ none: true }, false)).toBe('none')
    expect(answerKey({ values: [null, 2, -2] }, true)).toBe('−2; 2; –')
    expect(answerKey({ values: [10, 9] }, true)).toBe('9; 10')
  })

  it('erzeugt richtige und falsche Beispielantworten', () => {
    const random = seeded(7)
    for (const q of [roots, point, none]) {
      expect(numberCheck(q, numberLogic.sampleAnswer(q, true, random)).correctness).toBe(1)
      expect(numberCheck(q, numberLogic.sampleAnswer(q, false, random)).correctness).toBeLessThan(1)
      const r = numberLogic.randomAnswer(numberPublicPart(q), random)
      expect(numberLogic.answerSchema.safeParse(r).success).toBe(true)
    }
  })
})
