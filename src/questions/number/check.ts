import type { NumberValue } from '../../core/parseNumber'
import { formatValue } from '../../core/parseNumber'
import type { CheckResult } from '../../core/types'
import type { NumberAnswer, NumberQuestion, NumberSolution } from './schema'

export const DEFAULT_TOLERANCE = 0.01

/** Abstand zweier Werte (Punkte: größere Abweichung der Koordinaten); Infinity bei Typ-Mismatch */
function distance(a: NumberValue, b: NumberValue): number {
  if (Array.isArray(a) !== Array.isArray(b)) return Infinity
  if (Array.isArray(a) && Array.isArray(b)) {
    return Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]))
  }
  return Math.abs((a as number) - (b as number))
}

/** Toleranz mit kleinem Puffer gegen Rundungsfehler (0,1 + 0,2 …) */
function within(a: NumberValue, b: NumberValue, tolerance: number): boolean {
  return distance(a, b) <= tolerance + 1e-9
}

/**
 * Anteil richtiger Felder. Bei `unordered` werden Antworten und Lösungen als Multimenge verglichen:
 * jede Lösung wird höchstens einmal getroffen (CLAUDE.md 7.3).
 */
export function checkValues(solution: NumberSolution, answer: NumberAnswer): number {
  const { values: sol, tolerance, unordered } = solution
  if ('none' in answer) return sol.length === 0 ? 1 : 0
  if (sol.length === 0) return 0
  const given = answer.values

  if (!unordered) {
    const hits = sol.filter((s, i) => given[i] != null && within(given[i]!, s, tolerance)).length
    return hits / sol.length
  }

  // Multimenge: Paare nach Abstand sortiert gierig zuordnen
  const pairs: { g: number; s: number; d: number }[] = []
  given.forEach((g, gi) => {
    if (g == null) return
    sol.forEach((s, si) => {
      const d = distance(g, s)
      if (d <= tolerance + 1e-9) pairs.push({ g: gi, s: si, d })
    })
  })
  pairs.sort((a, b) => a.d - b.d)
  const usedG = new Set<number>()
  const usedS = new Set<number>()
  for (const p of pairs) {
    if (usedG.has(p.g) || usedS.has(p.s)) continue
    usedG.add(p.g)
    usedS.add(p.s)
  }
  return usedS.size / sol.length
}

export function numberSolution(q: NumberQuestion): NumberSolution {
  return {
    values: q.solution,
    tolerance: q.tolerance ?? DEFAULT_TOLERANCE,
    unordered: q.unordered ?? false,
  }
}

export function numberCheck(q: NumberQuestion, answer: NumberAnswer): CheckResult {
  return { correctness: checkValues(numberSolution(q), answer) }
}

/** Zahlen vor Punkten; Punkte nach x, dann y */
function compareValues(a: NumberValue | null, b: NumberValue | null): number {
  const [ax, ay] = Array.isArray(a) ? a : [a as number, -Infinity]
  const [bx, by] = Array.isArray(b) ? b : [b as number, -Infinity]
  if (Array.isArray(a) !== Array.isArray(b)) return Array.isArray(a) ? 1 : -1
  return ax - bx || (ay === by ? 0 : ay - by)
}

/** Schlüssel einer Antwort für die Verteilung (lesbar, bei `unordered` sortiert) */
export function answerKey(answer: NumberAnswer, unordered: boolean): string {
  if ('none' in answer) return 'none'
  const parts = answer.values.map((v) => (v == null ? '–' : formatValue(v)))
  if (unordered) {
    // ausgefüllte Werte aufsteigend, leere Felder ans Ende
    const filled = answer.values.filter((v) => v != null)
    filled.sort(compareValues)
    const empty = parts.length - filled.length
    return [...filled.map(formatValue), ...Array<string>(empty).fill('–')].join('; ')
  }
  return parts.join('; ')
}
