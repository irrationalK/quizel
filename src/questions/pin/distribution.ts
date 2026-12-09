import type { Media } from '../../core/types'
import { fromUnit, toUnit, type Pin, type PinPublic } from './schema'

/** Pins werden für die Verteilung auf ein 50 × 50-Raster gerundet */
export const GRID = 50

export function pinKey(board: Media, pin: Pin): string {
  const [u, v] = toUnit(board, pin.x, pin.y)
  const clamp = (n: number) => Math.min(GRID, Math.max(0, Math.round(n * GRID)))
  return `${clamp(u)}:${clamp(v)}`
}

/** Rasterzelle → Mittelpunkt im Einheitsquadrat und in Board-Koordinaten */
export function keyToPin(board: Media, key: string): { u: number; v: number; pin: Pin } | null {
  const m = /^(\d+):(\d+)$/.exec(key)
  if (!m) return null
  const u = Number(m[1]) / GRID
  const v = Number(m[2]) / GRID
  return { u, v, pin: fromUnit(board, u, v) }
}

/** Prozentangaben für absolut positionierte Elemente auf dem Brett */
export function at(u: number, v: number) {
  return { left: `${u * 100}%`, top: `${v * 100}%` }
}

/** Hinweis für die SuS, wie viele Punkte gesetzt werden sollen */
export function pinHint(data: PinPublic): string {
  if (data.targetCount !== null) {
    return data.targetCount === 1 ? 'Setze 1 Punkt.' : `Setze ${data.targetCount} Punkte.`
  }
  return data.maxPins === 1 ? 'Setze 1 Punkt.' : `Setze bis zu ${data.maxPins} Punkte.`
}
