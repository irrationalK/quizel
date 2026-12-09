import { parseValue } from '../../core/parseNumber'
import type { NumberAnswer } from './schema'

export const NONE_KEY = 'none'
export const OTHER_KEY = '__other'

/** Schlüssel der Verteilung zurück in eine Antwort (für die Markierung bei der Auflösung) */
export function keyToAnswer(key: string): NumberAnswer | null {
  if (key === NONE_KEY) return { none: true }
  const values = key.split('; ').map((part) => {
    if (part === '–') return null
    return parseValue(part, part.startsWith('(') ? 'point' : 'number')
  })
  return values.some((v, i) => v === null && key.split('; ')[i] !== '–') ? null : { values }
}

/** Lesbare Beschriftung eines Schlüssels */
export function keyLabel(key: string): string {
  if (key === NONE_KEY) return 'keine Lösung'
  if (key === OTHER_KEY) return 'andere Antworten'
  return key
}

/** Häufigste Antworten; der Rest wird als „andere Antworten“ zusammengefasst */
export function topAnswers(
  counts: Record<string, number>,
  limit: number,
): { keys: string[]; counts: Record<string, number> } {
  const sorted = Object.entries(counts)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'de', { numeric: true }))
  if (sorted.length <= limit) {
    return { keys: sorted.map(([k]) => k), counts }
  }
  const shown = sorted.slice(0, limit - 1)
  const rest = sorted.slice(limit - 1).reduce((sum, [, n]) => sum + n, 0)
  return {
    keys: [...shown.map(([k]) => k), OTHER_KEY],
    counts: { ...Object.fromEntries(shown), [OTHER_KEY]: rest },
  }
}
