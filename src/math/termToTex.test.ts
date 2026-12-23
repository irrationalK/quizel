import katex from 'katex'
import { describe, expect, it } from 'vitest'
import { termToTex } from './terms'

const tex = (t: string) => termToTex(t)?.replace(/\s+/g, '')

describe('termToTex', () => {
  it('schreibt Terme wie im Heft', () => {
    expect(tex('x^3 - 4*x')).toBe('{x}^{3}-4x')
    expect(tex('0.5*x^2')).toBe('0{,}5{x}^{2}')
    expect(tex('3*4')).toBe('3\\cdot4')
    expect(tex('1/x')).toBe('\\frac{1}{x}')
  })

  it('ergibt gültiges LaTeX', () => {
    const terms = ['-2x^5+x^2', '(x-1)(x+2)', 'sin(pi/2)', 'x^(1/3)', 'cbrt(x)', 'abs(x)', 'e^x']
    for (const t of terms) {
      const render = () => katex.renderToString(termToTex(t) ?? '\\fehler', { throwOnError: true })
      expect(render, t).not.toThrow()
    }
  })

  it('ungültige Terme ergeben null', () => {
    expect(termToTex('x^')).toBeNull()
    expect(termToTex('a*x')).toBeNull()
    expect(termToTex('a*x', ['x', 'a'])).not.toBeNull()
  })
})
