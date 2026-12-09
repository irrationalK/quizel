/**
 * Eingaben der SuS in Zahlen bzw. Punkte übersetzen (CLAUDE.md 7.3, Typ `number`).
 * Akzeptiert: Komma oder Punkt als Dezimaltrenner, Brüche `3/4`, Minuszeichen
 * (auch Unicode-Minus und Gedankenstrich), Leerzeichen, eine vorangestellte
 * Bezeichnung wie `x =` bzw. `x₁ =`; Punkte als `(2|0)`, `(2;0)`, `2|0`, `P(2|0)`.
 * Ungültige Eingaben ergeben null.
 */

export type NumberValue = number | [number, number]

const MINUS = /[−‒–—﹣－]/g
const NUMBER = /^[+-]?(\d+([.,]\d+)?|[.,]\d+)$/

/** Gemeinsame Vorbereitung: Leerzeichen und Sonderzeichen vereinheitlichen */
function normalize(input: string): string {
  return input
    .normalize('NFKC') // z. B. x₁ → x1, Vollbreite-Ziffern → Ziffern
    .replace(MINUS, '-')
    .replace(/\s+/g, '')
}

/** Vorangestellte Bezeichnung entfernen: `x=…`, `x1=…`, `y_0=…` */
function stripLabel(s: string): string {
  return s.replace(/^[a-zA-Z][a-zA-Z0-9_]*=/, '')
}

function plainNumber(s: string): number | null {
  if (!NUMBER.test(s)) return null
  const n = Number(s.replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

/** Zahl oder Bruch (`-3/4`, `1,5/2`), ohne Bezeichnung */
function numberOrFraction(s: string): number | null {
  const parts = s.split('/')
  if (parts.length === 1) return plainNumber(s)
  if (parts.length !== 2) return null
  const [a, b] = parts
  // Vorzeichen nur vorne: `-3/4` ja, `3/-4` nein
  if (/^[+-]/.test(b)) return null
  const num = plainNumber(a)
  const den = plainNumber(b)
  if (num === null || den === null || den === 0) return null
  return num / den
}

/** Einzelne Zahl (auch Bruch) */
export function parseNumber(input: string): number | null {
  const s = stripLabel(normalize(input))
  if (s === '') return null
  const n = numberOrFraction(s)
  // -0 als 0 behandeln
  return n === null ? null : n === 0 ? 0 : n
}

/** Punkt `(x|y)`, `(x;y)`, `x|y`, auch mit Namen davor: `P(2|0)`, `H = (1|-1)` */
export function parsePoint(input: string): [number, number] | null {
  let s = normalize(input)
  s = s.replace(/^[a-zA-Z][a-zA-Z0-9_]*=?(?=\()/, '') // P(…) bzw. P=(…)
  s = stripLabel(s)
  const inner = /^\((.*)\)$/.exec(s)?.[1] ?? s
  const parts = inner.split(/[|;]/)
  if (parts.length !== 2) return null
  const x = numberOrFraction(parts[0])
  const y = numberOrFraction(parts[1])
  if (x === null || y === null) return null
  return [x === 0 ? 0 : x, y === 0 ? 0 : y]
}

/** Nach Feldart: Zahl oder Punkt */
export function parseValue(input: string, kind: 'number' | 'point'): NumberValue | null {
  return kind === 'point' ? parsePoint(input) : parseNumber(input)
}

const DE_NUMBER = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 4, useGrouping: false })

/** Anzeige auf Deutsch: Komma, echtes Minuszeichen, höchstens 4 Nachkommastellen */
export function formatNumber(n: number): string {
  const text = DE_NUMBER.format(n === 0 ? 0 : n)
  return text === '-0' ? '0' : text.replace('-', '−')
}

/** Zahl oder Punkt anzeigen, z. B. „0,5“ oder „(2 | −1)“ */
export function formatValue(v: NumberValue): string {
  return Array.isArray(v) ? `(${formatNumber(v[0])} | ${formatNumber(v[1])})` : formatNumber(v)
}
