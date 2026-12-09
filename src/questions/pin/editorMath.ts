import type { Media } from '../../core/types'
import { fromUnit, toUnit, type PinTarget } from './schema'

/** „Runde“ Schrittweite für etwa 1/50 der Spannweite: 0,1 bei 10 Einheiten, 1 bei 100 … */
export function niceStep(range: number): number {
  if (!(range > 0)) return 0.01
  return 10 ** Math.floor(Math.log10(range / 50))
}

export function snapTo(value: number, step: number): number {
  const n = Math.round(value / step) * step
  // Rundungsfehler wie 0.30000000000000004 vermeiden
  return Number(n.toFixed(Math.max(0, -Math.floor(Math.log10(step)))))
}

/** Raster zum Setzen von Zielen und Standard-Toleranz (≈ 4 % der Spannweite) */
export function pinGrid(board: Media) {
  if (board.kind === 'image') return { x: 0.01, y: 0.01, dx: 0.04, dy: 0.04 }
  const [x0, x1, y0, y1] = board.viewport
  const x = niceStep(x1 - x0)
  const y = niceStep(y1 - y0)
  return {
    x,
    y,
    dx: Math.max(x, snapTo((x1 - x0) * 0.04, x)),
    dy: Math.max(y, snapTo((y1 - y0) * 0.04, y)),
  }
}

/** Ziel beim Wechsel des Bretts an die gleiche relative Stelle setzen */
export function retarget(from: Media, to: Media, t: PinTarget): PinTarget {
  const [u, v] = toUnit(from, t.x, t.y)
  const [u2, v2] = toUnit(from, t.x + t.dx, t.y + t.dy)
  const p = fromUnit(to, u, v)
  const p2 = fromUnit(to, u2, v2)
  const grid = pinGrid(to)
  return {
    ...t,
    x: snapTo(p.x, grid.x),
    y: snapTo(p.y, grid.y),
    dx: Math.max(grid.x, snapTo(Math.abs(p2.x - p.x), grid.x)),
    dy: Math.max(grid.y, snapTo(Math.abs(p2.y - p.y), grid.y)),
  }
}
