import type { CheckResult } from '../../core/types'
import type { Pin, PinAnswer, PinQuestion, PinTarget } from './schema'

/** Abstand im Verhältnis zur Toleranz-Ellipse: ≤ 1 heißt getroffen (Rand eingeschlossen) */
export function ellipseDistance(t: PinTarget, p: Pin): number {
  return ((p.x - t.x) / t.dx) ** 2 + ((p.y - t.y) / t.dy) ** 2
}

const EPS = 1e-9

/**
 * Ordnet jedem Ziel höchstens einen Pin zu (gierig nach Abstand).
 * Ergebnis: für jeden Pin der Index des getroffenen Ziels oder null.
 */
export function matchPins(targets: readonly PinTarget[], pins: readonly Pin[]): (number | null)[] {
  const pairs: { t: number; p: number; d: number }[] = []
  targets.forEach((t, ti) =>
    pins.forEach((p, pi) => {
      const d = ellipseDistance(t, p)
      if (d <= 1 + EPS) pairs.push({ t: ti, p: pi, d })
    }),
  )
  pairs.sort((a, b) => a.d - b.d)
  const result: (number | null)[] = pins.map(() => null)
  const usedT = new Set<number>()
  for (const { t, p } of pairs) {
    if (usedT.has(t) || result[p] !== null) continue
    usedT.add(t)
    result[p] = t
  }
  return result
}

/** correctness = (getroffene Ziele − überzählige falsche Pins) / Anzahl Ziele, mindestens 0 */
export function scorePins(targets: readonly PinTarget[], pins: readonly Pin[]): number {
  const match = matchPins(targets, pins)
  const hits = match.filter((m) => m !== null).length
  const wrong = match.length - hits
  return Math.max(0, (hits - wrong) / targets.length)
}

export function pinCheck(q: PinQuestion, answer: PinAnswer): CheckResult {
  return { correctness: scorePins(q.targets, answer.pins.slice(0, q.maxPins)) }
}
