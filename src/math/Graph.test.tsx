import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { GraphSpec } from '../core/types'
import { Graph } from './Graph'
import { formatTick, graphAspect, tickStep } from './graphBoard'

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

  it('begrenzt das Seitenverhältnis', () => {
    expect(graphAspect([-3, 3, -2, 4])).toBe(1)
    expect(graphAspect([-10, 10, -1, 1])).toBe(1.8)
    expect(graphAspect([-1, 1, -10, 10])).toBe(0.8)
  })
})
