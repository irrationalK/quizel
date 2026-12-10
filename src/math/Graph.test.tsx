import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { GraphSpec } from '../core/types'
import { Graph } from './Graph'
import {
  describeGraph,
  drawGraph,
  formatTick,
  graphAspect,
  gridStep,
  gridValues,
  labelNormal,
  tickStep,
  type JxgBoard,
} from './graphBoard'

const created: { type: string; parents: unknown[] }[] = []
const initBoard = vi.fn()
vi.mock('jsxgraph', () => ({
  default: {
    JSXGraph: {
      initBoard: (...args: unknown[]) => {
        initBoard(...args)
        return {
          create: (type: string, parents: unknown[]) => {
            created.push({ type, parents })
            return {}
          },
          resizeContainer: () => {},
          update: () => {},
          on: () => {},
          getUsrCoordsOfMouse: () => [0, 0],
        }
      },
      freeBoard: () => {},
    },
  },
}))

const spec: GraphSpec = {
  kind: 'graph',
  viewport: [-3, 3, -2, 4],
  functions: [
    { term: 'x^4 - 2*x^2', label: 'f' },
    { term: 'sqrt(x)', domain: [0, 3] },
  ],
  points: [{ x: 1, y: -1, label: 'T' }],
}

describe('Graph', () => {
  it('zeichnet Achsen, Funktionen und Punkte', async () => {
    render(<Graph spec={spec} />)
    expect(screen.getByRole('img').getAttribute('aria-label')).toContain('f: x^4 - 2*x^2')
    await waitFor(() => expect(initBoard).toHaveBeenCalled())
    const [, attrs] = initBoard.mock.calls[0] as [string, { boundingbox: number[] }]
    expect(attrs.boundingbox).toEqual([-3, 4, 3, -2])
    const types = created.map((c) => c.type)
    expect(types.filter((t) => t === 'axis')).toHaveLength(2)
    expect(types.filter((t) => t === 'functiongraph')).toHaveLength(2)
    expect(types.filter((t) => t === 'point')).toHaveLength(1)

    const graphs = created.filter((c) => c.type === 'functiongraph')
    const [f, a, b] = graphs[0].parents as [(x: number) => number, number, number]
    expect(f(1)).toBe(-1)
    expect([a, b]).toEqual([-3, 3])
    expect(graphs[1].parents.slice(1)).toEqual([0, 3])
  })
})

describe('Hilfsfunktionen', () => {
  it('wählt runde Einteilungen', () => {
    expect(tickStep(6, 8)).toBe(1)
    expect(tickStep(20, 8)).toBe(5)
    expect(tickStep(2, 8)).toBe(0.5)
    expect(tickStep(100, 10)).toBe(10)
  })

  it('beschriftet auf Deutsch', () => {
    expect(formatTick(-2)).toBe('−2')
    expect(formatTick(0.5)).toBe('0,5')
    expect(formatTick(0.1 + 0.2)).toBe('0,3')
  })

  it('übernimmt das Seitenverhältnis genau (quadratische Kästchen)', () => {
    expect(graphAspect([-3, 3, -2, 4])).toBe(1)
    expect(graphAspect([-10, 10, -1, 1])).toBe(10)
    expect(graphAspect([-3, 3, -6, 6])).toBe(0.5)
    expect(graphAspect([0, 0, 0, 1])).toBe(4 / 3)
  })

  it('nimmt für x und y denselben Gitterabstand', () => {
    expect(gridStep([-3, 3, -6, 6])).toBe(2)
    expect(gridStep([-3, 3, -2, 4])).toBe(1)
    expect(gridStep([-5, 5, -5, 5])).toBe(1)
    // ohne Achsen: 1 Einheit je Kästchen bis 20 Einheiten
    expect(gridStep([-1, 9, -1, 7], false)).toBe(1)
    expect(gridStep([0, 20, 0, 10], false)).toBe(1)
    expect(gridStep([0, 30, 0, 10], false)).toBe(2)
    expect(gridValues(-3, 3, 2)).toEqual([-2, 0, 2])
    expect(gridValues(0.5, 2, 0.5)).toEqual([0.5, 1, 1.5, 2])
  })
})

describe('drawGraph', () => {
  function record(s: GraphSpec) {
    const calls: { type: string; parents: unknown[]; attrs?: Record<string, unknown> }[] = []
    const board = {
      create: (type: string, parents: unknown[], attrs?: Record<string, unknown>) => {
        calls.push({ type, parents, attrs })
        return {}
      },
    } as unknown as JxgBoard
    drawGraph(board, s, 'device')
    return calls
  }
  const geometry: GraphSpec = {
    kind: 'graph',
    viewport: [0, 6, 0, 4],
    functions: [],
    segments: [{ from: [1, 0], to: [1, 3], dashed: true, label: 'h' }],
    polygons: [
      {
        points: [
          [2, 1],
          [5, 1],
          [5, 3],
          [2, 3],
        ],
        fill: true,
        label: 'R',
      },
    ],
  }

  it('zeichnet Strecken (auch senkrecht) und Vielecke', () => {
    const calls = record(geometry)
    const segment = calls.find((c) => c.type === 'segment' && c.attrs?.dash === 2)
    expect(segment?.parents).toEqual([
      [1, 0],
      [1, 3],
    ])
    const polygon = calls.find((c) => c.type === 'polygon')
    expect(polygon?.parents).toHaveLength(4)
    expect(polygon?.attrs?.fillOpacity).toBe(0.3)
    expect(calls.filter((c) => c.type === 'axis')).toHaveLength(2)
  })

  it('beschriftet Strecken mit Abstand zur Linie und Vielecke in der Mitte', () => {
    const texts = record(geometry).filter((c) => c.type === 'text')
    const at = (name: string) => {
      const [x, y] = texts.find((t) => t.parents[2] === name)!.parents as [
        () => number,
        () => number,
      ]
      return [x(), y()]
    }
    // senkrechte Strecke h: links daneben (weg vom Rechteck), 20 px bei 50 px je Einheit
    expect(at('h')).toEqual([0.6, 1.5])
    expect(at('R')).toEqual([3.5, 2])
    expect(texts[0].attrs?.fontSize).toBe(18)
  })

  it('legt Beschriftungen außen an ein Dreieck', () => {
    const triangle: [number, number][][] = [
      [
        [0, 0],
        [4, 0],
        [4, 3],
      ],
    ]
    const round = (v: number[]) => v.map((x) => Math.round(x) + 0)
    expect(round(labelNormal([0, 0], [4, 0], triangle))).toEqual([0, -1]) // unten
    expect(round(labelNormal([4, 0], [4, 3], triangle))).toEqual([1, 0]) // rechts
    const [nx, ny] = labelNormal([0, 0], [4, 3], triangle) // Hypotenuse: links oben
    expect(nx).toBeLessThan(0)
    expect(ny).toBeGreaterThan(0)
    expect(round(labelNormal([0, 0], [2, 0]))).toEqual([0, 1]) // ohne Vieleck: oben
  })

  it('ohne Achsen bleibt das Gitter als eigene Linien', () => {
    const calls = record({ ...geometry, segments: [], polygons: [], axes: false })
    expect(calls.filter((c) => c.type === 'axis')).toHaveLength(0)
    // Abstand 1: 7 senkrechte und 5 waagerechte Linien
    expect(calls.filter((c) => c.type === 'segment')).toHaveLength(12)
    const none = record({ ...geometry, segments: [], polygons: [], axes: false, grid: false })
    expect(none).toHaveLength(0)
  })

  it('beschreibt Strecken und Vielecke für Screenreader', () => {
    const text = describeGraph({ ...geometry, axes: false })
    expect(text).toContain('Kästchengitter')
    expect(text).toContain('h von (1 | 0) bis (1 | 3)')
    expect(text).toContain('R mit den Ecken (2 | 1), (5 | 1), (5 | 3), (2 | 3)')
  })
})
