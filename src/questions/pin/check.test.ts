import { describe, expect, it } from 'vitest'
import { matchPins, pinCheck, scorePins } from './check'
import { keyToPin, pinKey } from './distribution'
import { pinLogic } from './logic'
import { pinPublicPart } from './publicPart'
import { pinSchema, type PinTarget } from './schema'

const q = pinSchema.parse({
  id: 'q2',
  type: 'pin',
  prompt: 'Setze alle Extrempunkte von $f(x)=x^4-2x^2$.',
  board: { kind: 'graph', viewport: [-3, 3, -2, 4], functions: [{ term: 'x^4 - 2*x^2' }] },
  targets: [
    { x: -1, y: -1, dx: 0.25, dy: 0.3 },
    { x: 0, y: 0, dx: 0.25, dy: 0.3 },
    { x: 1, y: -1, dx: 0.25, dy: 0.3 },
  ],
  maxPins: 4,
})

const T: PinTarget = { x: 0, y: 0, dx: 0.5, dy: 0.2 }

function seeded(seed: number) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }
}

describe('pin: Prüfung', () => {
  it('trifft alle Ziele', () => {
    const pins = [
      { x: 1.1, y: -0.9 },
      { x: -0.95, y: -1.1 },
      { x: 0, y: 0.1 },
    ]
    expect(pinCheck(q, { pins }).correctness).toBe(1)
  })

  it('zählt Pins am Rand der Ellipse als Treffer', () => {
    expect(scorePins([T], [{ x: 0.5, y: 0 }])).toBe(1)
    expect(scorePins([T], [{ x: 0, y: -0.2 }])).toBe(1)
    expect(scorePins([T], [{ x: 0.51, y: 0 }])).toBe(0)
    // innerhalb des Rechtecks, aber außerhalb der Ellipse
    expect(scorePins([T], [{ x: 0.45, y: 0.15 }])).toBe(0)
  })

  it('zieht überzählige falsche Pins ab', () => {
    const two = [
      { x: -1, y: -1 },
      { x: 1, y: -1 },
    ]
    expect(pinCheck(q, { pins: two }).correctness).toBeCloseTo(2 / 3)
    expect(pinCheck(q, { pins: [...two, { x: 2, y: 3 }] }).correctness).toBeCloseTo(1 / 3)
    expect(pinCheck(q, { pins: [{ x: 2, y: 3 }] }).correctness).toBe(0)
  })

  it('ordnet jedem Ziel höchstens einen Pin zu', () => {
    // zwei Pins im selben Ziel: einer zählt, der andere ist überzählig
    expect(
      matchPins(
        [T],
        [
          { x: 0.1, y: 0 },
          { x: 0, y: 0 },
        ],
      ),
    ).toEqual([null, 0])
    expect(
      scorePins(
        [T],
        [
          { x: 0.1, y: 0 },
          { x: 0, y: 0 },
        ],
      ),
    ).toBe(0)
  })

  it('verteilt nah beieinander liegende Ziele sinnvoll', () => {
    const a = { x: 0, y: 0, dx: 1, dy: 1 }
    const b = { x: 1, y: 0, dx: 1, dy: 1 }
    // Pin 1 liegt in beiden, Pin 2 nur in b → beide getroffen
    expect(
      scorePins(
        [a, b],
        [
          { x: 0.1, y: 0 },
          { x: 1.2, y: 0 },
        ],
      ),
    ).toBe(1)
  })

  it('wertet höchstens maxPins Pins', () => {
    const pins = [
      { x: -1, y: -1 },
      { x: 0, y: 0 },
      { x: 1, y: -1 },
      { x: 2, y: 3 },
      { x: -2, y: 3 },
    ]
    expect(pinCheck(q, { pins }).correctness).toBeCloseTo(2 / 3)
  })
})

describe('pin: Schema', () => {
  const base = { id: 'x', type: 'pin', prompt: '?' }
  const graph = { kind: 'graph', viewport: [-3, 3, -2, 4], functions: [] }
  it('prüft maxPins und Lage der Ziele', () => {
    const t = { x: 0, y: 0, dx: 0.2, dy: 0.2 }
    expect(
      pinSchema.safeParse({ ...base, board: graph, targets: [t, t], maxPins: 1 }).success,
    ).toBe(false)
    expect(
      pinSchema.safeParse({ ...base, board: graph, targets: [{ ...t, x: 5 }], maxPins: 1 }).success,
    ).toBe(false)
    const image = { kind: 'image', src: 'examples/bild.png', alt: 'Bild' }
    expect(
      pinSchema.safeParse({
        ...base,
        board: image,
        targets: [{ ...t, x: 0.5, y: 0.5 }],
        maxPins: 1,
      }).success,
    ).toBe(true)
    expect(
      pinSchema.safeParse({ ...base, board: image, targets: [{ ...t, x: 2 }], maxPins: 1 }).success,
    ).toBe(false)
  })
})

describe('pin: publicPart', () => {
  it('verrät die Ziele nicht', () => {
    const data = pinPublicPart(q)
    expect(data.targetCount).toBeNull()
    expect(JSON.stringify(data)).not.toMatch(/targets|"dx"|"dy"/)
    expect(pinPublicPart({ ...q, showPinCount: true }).targetCount).toBe(3)
  })
})

describe('pin: Verteilung und Simulation', () => {
  it('rundet Pins auf ein Raster und zurück', () => {
    const key = pinKey(q.board, { x: 1, y: -1 })
    expect(key).toBe(`${Math.round((4 / 6) * 50)}:${Math.round((5 / 6) * 50)}`)
    const back = keyToPin(q.board, key)!
    expect(back.pin.x).toBeCloseTo(1, 1)
    expect(back.pin.y).toBeCloseTo(-1, 1)
  })

  it('zählt doppelte Pins einer Antwort nur einmal', () => {
    const keys = pinLogic.distributionKeys(
      {
        pins: [
          { x: 1, y: -1 },
          { x: 1.01, y: -1 },
        ],
      },
      pinPublicPart(q),
    )
    expect(keys).toHaveLength(1)
  })

  it('erzeugt richtige und falsche Beispielantworten', () => {
    const random = seeded(3)
    for (let i = 0; i < 20; i++) {
      expect(pinCheck(q, pinLogic.sampleAnswer(q, true, random)).correctness).toBe(1)
      expect(pinCheck(q, pinLogic.sampleAnswer(q, false, random)).correctness).toBeLessThan(1)
      const r = pinLogic.randomAnswer(pinPublicPart(q), random)
      expect(pinLogic.answerSchema.safeParse(r).success).toBe(true)
      expect(r.pins.length).toBeLessThanOrEqual(4)
    }
  })
})
