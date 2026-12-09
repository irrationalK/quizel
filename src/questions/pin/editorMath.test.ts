import { describe, expect, it } from 'vitest'
import { niceStep, pinGrid, retarget, snapTo } from './editorMath'

describe('Anpinnen im Editor', () => {
  it('runde Schrittweiten', () => {
    expect(niceStep(10)).toBe(0.1)
    expect(niceStep(6)).toBe(0.1)
    expect(niceStep(100)).toBe(1)
    expect(niceStep(1)).toBe(0.01)
  })

  it('rastet ohne Rundungsfehler ein', () => {
    expect(snapTo(0.29999, 0.1)).toBe(0.3)
    expect(snapTo(-1.04, 0.1)).toBe(-1)
    expect(snapTo(37.6, 1)).toBe(38)
  })

  it('Standard-Toleranz etwa 4 % der Spannweite', () => {
    expect(pinGrid({ kind: 'graph', viewport: [-5, 5, -2, 4], functions: [] })).toMatchObject({
      dx: 0.4,
      dy: 0.2,
    })
  })

  it('Ziel bleibt beim Wechsel des Bretts an der gleichen Stelle', () => {
    const graph = {
      kind: 'graph' as const,
      viewport: [0, 10, 0, 10] as [number, number, number, number],
      functions: [],
    }
    const image = { kind: 'image' as const, src: 'a.svg', alt: '' }
    const t = retarget(graph, image, { x: 2, y: 8, dx: 1, dy: 1 })
    expect(t).toMatchObject({ x: 0.2, y: 0.2, dx: 0.1, dy: 0.1 })
    expect(retarget(image, graph, t)).toMatchObject({ x: 2, y: 8, dx: 1, dy: 1 })
  })
})
