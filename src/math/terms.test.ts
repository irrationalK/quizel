import { describe, expect, it } from 'vitest'
import { compileTerm, termError } from './terms'

const at = (term: string, x: number) => compileTerm(term)({ x })

describe('compileTerm', () => {
  it('rechnet ganzrationale Funktionen', () => {
    expect(at('x^4 - 2*x^2', 1)).toBe(-1)
    expect(at('-2x^5 + x^2', 2)).toBe(-60)
    expect(at('(x-1)(x+2)', 3)).toBe(10)
  })

  it('kennt Standardfunktionen und Konstanten', () => {
    expect(at('sin(pi/2)', 0)).toBe(1)
    expect(at('sqrt(x)', 9)).toBe(3)
    expect(at('ln(e)', 0)).toBe(1)
    expect(at('exp(0) + abs(x)', -2)).toBe(3)
    expect(at('cbrt(x)', -8)).toBe(-2)
  })

  it('liefert NaN für nicht reelle oder unendliche Werte', () => {
    expect(at('sqrt(x)', -1)).toBeNaN()
    expect(at('1/x', 0)).toBeNaN()
    // ungerade Wurzeln negativer Zahlen sind reell
    expect(at('x^(1/3)', -8)).toBeCloseTo(-2)
    expect(at('x^(1/2)', -4)).toBeNaN()
  })

  it('erlaubt weitere Variablen (z. B. Parameter)', () => {
    expect(compileTerm('a*x^3 - 2*x', ['x', 'a'])({ x: 2, a: 1 })).toBe(4)
  })

  it('lehnt unbekannte Variablen, Funktionen und Ausdrücke ab', () => {
    expect(termError('x + y')).toMatch(/Unbekannte Variable „y“/)
    expect(termError('evaluate("1")')).toMatch(/Unbekannte Funktion|nur Zahlen/)
    expect(termError('import(x)')).toMatch(/Unbekannte Funktion „import“/)
    expect(termError('x = 2')).toMatch(/nicht erlaubt/)
    expect(termError('[1, 2]')).toMatch(/nicht erlaubt/)
    expect(termError('f(x) = x')).not.toBeNull()
    expect(termError('x >= 1')).not.toBeNull()
    expect(termError('x!')).not.toBeNull()
  })

  it('meldet Syntaxfehler und leere Terme', () => {
    expect(termError('x^')).toMatch(/kein gültiger Term/)
    expect(termError('  ')).toMatch(/leer/)
    expect(termError('x^2 + 1')).toBeNull()
  })
})
