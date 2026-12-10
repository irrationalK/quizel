import { describe, expect, it } from 'vitest'
import { parseMathText } from './parseMathText'

describe('parseMathText', () => {
  it('trennt Text und Inline-Formeln', () => {
    expect(parseMathText('Für $x \\to \\infty$ gilt')).toEqual([
      { kind: 'text', value: 'Für ' },
      { kind: 'math', value: 'x \\to \\infty', display: false },
      { kind: 'text', value: ' gilt' },
    ])
  })

  it('erkennt abgesetzte Formeln', () => {
    expect(parseMathText('$$f(x)=x^2$$')).toEqual([
      { kind: 'math', value: 'f(x)=x^2', display: true },
    ])
  })

  it('behandelt \\$ als Dollarzeichen', () => {
    expect(parseMathText('Kostet 5 \\$')).toEqual([{ kind: 'text', value: 'Kostet 5 $' }])
  })

  it('lässt ein einzelnes $ ohne Gegenstück als Text stehen', () => {
    expect(parseMathText('5 $ Rabatt')).toEqual([{ kind: 'text', value: '5 $ Rabatt' }])
  })

  it('versteht fett, kursiv und Zeilenumbrüche', () => {
    expect(parseMathText('**Merke:** *immer*\nprüfen')).toEqual([
      { kind: 'text', value: 'Merke:', bold: true },
      { kind: 'text', value: ' ' },
      { kind: 'text', value: 'immer', italic: true },
      { kind: 'break' },
      { kind: 'text', value: 'prüfen' },
    ])
  })

  it('fett und kursiv wirken auch über Formeln hinweg', () => {
    expect(parseMathText('Flächeninhalt **$1$ cm²**.')).toEqual([
      { kind: 'text', value: 'Flächeninhalt ' },
      { kind: 'math', value: '1', display: false, bold: true },
      { kind: 'text', value: ' cm²', bold: true },
      { kind: 'text', value: '.' },
    ])
    expect(parseMathText('*für $x>0$ gilt*')).toEqual([
      { kind: 'text', value: 'für ', italic: true },
      { kind: 'math', value: 'x>0', display: false, italic: true },
      { kind: 'text', value: ' gilt', italic: true },
    ])
  })

  it('Sternchen und Unterstriche in Formeln bleiben Formel', () => {
    expect(parseMathText('$a_1 * b_2$ und *c*')).toEqual([
      { kind: 'math', value: 'a_1 * b_2', display: false },
      { kind: 'text', value: ' und ' },
      { kind: 'text', value: 'c', italic: true },
    ])
  })

  it('lässt HTML als reinen Text stehen', () => {
    expect(parseMathText('<b>x</b>')).toEqual([{ kind: 'text', value: '<b>x</b>' }])
  })
})
