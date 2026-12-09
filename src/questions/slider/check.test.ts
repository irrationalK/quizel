import { describe, expect, it } from 'vitest'
import { buildBins } from './bins'
import { sliderCheck } from './check'
import { sliderLogic } from './logic'
import { sliderPublicPart } from './publicPart'
import { sliderSchema } from './schema'
import { formatValue, graphWithValue, snap, startValue, stepDecimals } from './values'

const base = {
  id: 's',
  type: 'slider',
  prompt: 'Stelle $a$ so ein, dass der Graph durch $P(2|4)$ verläuft.',
  min: -3,
  max: 3,
  step: 0.1,
  solution: 0.5,
  tolerance: 0.1,
}
const q = sliderSchema.parse({
  ...base,
  liveGraph: {
    kind: 'graph',
    viewport: [-3, 3, -5, 5],
    functions: [{ term: 'a*x^3' }],
    points: [{ x: 2, y: 4, label: 'P' }],
    parameter: 'a',
  },
})

describe('slider – Prüfung', () => {
  it('innerhalb der Toleranz (auch am Rand) = 1', () => {
    expect(sliderCheck(q, { value: 0.5 })).toEqual({ correctness: 1 })
    expect(sliderCheck(q, { value: 0.6 })).toEqual({ correctness: 1 })
    expect(sliderCheck(q, { value: 0.4 })).toEqual({ correctness: 1 })
  })

  it('außerhalb ohne partial = 0, mit partial linear bis 0 bei doppelter Toleranz', () => {
    expect(sliderCheck(q, { value: 0.65 })).toEqual({ correctness: 0 })
    const p = { ...q, partial: true }
    expect(sliderCheck(p, { value: 0.65 }).correctness).toBeCloseTo(0.5)
    expect(sliderCheck(p, { value: 0.7 }).correctness).toBeCloseTo(0, 5)
    expect(sliderCheck(p, { value: 0.9 })).toEqual({ correctness: 0 })
  })

  it('Werte außerhalb des Bereichs werden begrenzt', () => {
    const edge = { ...q, solution: 3 }
    expect(sliderCheck(edge, { value: 99 })).toEqual({ correctness: 1 })
  })

  it('publicPart ohne Lösung und Toleranz', () => {
    const pub = sliderPublicPart(q)
    expect(pub).not.toHaveProperty('solution')
    expect(pub).not.toHaveProperty('tolerance')
    expect(pub.liveGraph?.parameter).toBe('a')
  })
})

describe('slider – Schema', () => {
  it('prüft Bereich, Schrittweite und Lösung', () => {
    expect(sliderSchema.safeParse({ ...base, min: 3, max: 3 }).success).toBe(false)
    expect(sliderSchema.safeParse({ ...base, step: 0 }).success).toBe(false)
    expect(sliderSchema.safeParse({ ...base, solution: 4 }).success).toBe(false)
    expect(sliderSchema.safeParse({ ...base, step: 0.0001 }).success).toBe(false)
  })

  it('Live-Graph: nur der angegebene Parameter, nicht x oder e', () => {
    const lg = (term: string, parameter: string) =>
      sliderSchema.safeParse({
        ...base,
        liveGraph: { kind: 'graph', viewport: [-1, 1, -1, 1], functions: [{ term }], parameter },
      }).success
    expect(lg('a*x^2 + b', 'a')).toBe(false)
    expect(lg('k*sin(x)', 'k')).toBe(true)
    expect(lg('x^2', 'x')).toBe(false)
    expect(lg('e*x', 'e')).toBe(false)
  })
})

describe('slider – Hilfen', () => {
  it('Raster, Startwert und Formatierung', () => {
    expect(stepDecimals(0.1)).toBe(1)
    expect(stepDecimals(0.25)).toBe(2)
    expect(stepDecimals(1)).toBe(0)
    expect(snap(0.123, -3, 3, 0.1)).toBe(0.1)
    expect(snap(7, -3, 3, 0.1)).toBe(3)
    expect(snap(0.30000000000000004, 0, 1, 0.1)).toBe(0.3)
    expect(startValue(-3, 3, 0.1)).toBe(0)
    expect(startValue(0, 5, 2)).toBe(2)
    expect(formatValue(-1.5, 0.1)).toBe('−1,5')
  })

  it('setzt den Parameter ein, Funktionsnamen bleiben', () => {
    const g = graphWithValue(
      {
        kind: 'graph',
        viewport: [-1, 1, -1, 1],
        functions: [{ term: 'a*tan(x) + a^2' }],
        parameter: 'a',
      },
      -2,
    )
    expect(g.functions[0].term).toBe('(-2)*tan(x) + (-2)^2')
    expect(g).not.toHaveProperty('parameter')
  })

  it('Histogramm: je Stufe bzw. 20 Klassen', () => {
    const few = buildBins({ counts: { '0': 2, '1': 1, '3': 4 }, total: 7 }, 0, 4, 1)
    expect(few.map((b) => b.count)).toEqual([2, 1, 0, 4, 0])
    const many = buildBins({ counts: { '-3': 1, '3': 2, '0': 5 }, total: 8 }, -3, 3, 0.1)
    expect(many).toHaveLength(20)
    expect(many[0].count).toBe(1)
    expect(many[19].count).toBe(2)
    expect(many[10].count).toBe(5)
  })
})

describe('slider – Simulation', () => {
  it('richtige Antworten treffen, falsche nicht', () => {
    for (let i = 0; i < 30; i++) {
      expect(sliderCheck(q, sliderLogic.sampleAnswer(q, true, Math.random)).correctness).toBe(1)
      expect(sliderCheck(q, sliderLogic.sampleAnswer(q, false, Math.random)).correctness).toBe(0)
    }
  })
})
