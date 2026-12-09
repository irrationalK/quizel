import type { GraphSpec } from '../../core/types'

/** Nachkommastellen der Schrittweite (0,1 → 1; 0,25 → 2) */
export function stepDecimals(step: number): number {
  const s = String(step)
  if (s.includes('e-')) return Number(s.split('e-')[1])
  return s.includes('.') ? s.split('.')[1].length : 0
}

/** Wert auf das Raster min + k·step legen und in den Bereich zwingen */
export function snap(value: number, min: number, max: number, step: number): number {
  const k = Math.round((value - min) / step)
  const v = Math.min(max, Math.max(min, min + k * step))
  return Number(v.toFixed(Math.min(10, stepDecimals(step) + stepDecimals(min))))
}

export function formatValue(value: number, step: number): string {
  // echtes Minuszeichen (U+2212) statt Bindestrich
  return value
    .toLocaleString('de-DE', { maximumFractionDigits: stepDecimals(step) })
    .replace('-', '−')
}

/** Startwert am Gerät: Mitte des Bereichs (verrät nichts) */
export function startValue(min: number, max: number, step: number): number {
  return snap((min + max) / 2, min, max, step)
}

/**
 * Graph mit eingesetztem Parameterwert, z. B. `a*x^3` mit a = 2 → `(2)*x^3`.
 * Der Parameter ist ein einzelner Buchstabe; Funktionsnamen (z. B. „tan“) bleiben unberührt.
 */
export function graphWithValue(graph: GraphSpec & { parameter: string }, value: number): GraphSpec {
  const { parameter, ...spec } = graph
  const pattern = new RegExp(`(?<![A-Za-z])${parameter}(?![A-Za-z])`, 'g')
  return {
    ...spec,
    functions: spec.functions.map((f) => ({ ...f, term: f.term.replace(pattern, `(${value})`) })),
  }
}
