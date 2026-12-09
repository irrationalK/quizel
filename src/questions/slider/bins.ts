import type { Distribution } from '../../core/types'

export type Bin = { from: number; to: number; count: number }

/** Häufigkeiten in Klassen: bei wenigen Stufen je Stufe, sonst 20 gleich breite Klassen. */
export function buildBins(dist: Distribution, min: number, max: number, step: number): Bin[] {
  const steps = Math.round((max - min) / step) + 1
  const n = steps <= 30 ? steps : 20
  const width = steps <= 30 ? step : (max - min) / n
  const bins: Bin[] = Array.from({ length: n }, (_, i) => {
    const from = steps <= 30 ? min + i * step : min + i * width
    return { from, to: steps <= 30 ? from : from + width, count: 0 }
  })
  for (const [key, count] of Object.entries(dist.counts)) {
    const v = Number(key)
    if (!Number.isFinite(v)) continue
    const i =
      steps <= 30 ? Math.round((v - min) / step) : Math.min(n - 1, Math.floor((v - min) / width))
    if (bins[i]) bins[i].count += count
  }
  return bins
}
