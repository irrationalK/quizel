import { describe, expect, it } from 'vitest'
import type { Question } from '../../core/quizSchema'
import type { Media } from '../../core/types'
import { detailsSummary, mediaSummary, snippet } from './summaries'

const q = (patch: object) => ({ id: 'q', type: 'mc', prompt: '', ...patch }) as unknown as Question
const graph = (...terms: string[]) =>
  ({ kind: 'graph', viewport: [0, 1, 0, 1], functions: terms.map((term) => ({ term })) }) as Media

describe('Kurztexte im Editor', () => {
  it('Aufgabentext in einer Zeile mit Formeln', () => {
    expect(snippet(q({ prompt: 'Löse\n\n$$x^2=4$$  bitte' }))).toBe('Löse $x^2=4$ bitte')
    expect(snippet(q({ type: 'slide', title: 'Merke', prompt: 'Text' }))).toBe('Merke')
    expect(snippet(q({ prompt: '  ' }))).toBe('(ohne Text)')
  })

  it('Graph oder Bild', () => {
    expect(mediaSummary(undefined)).toBe('ohne')
    expect(mediaSummary(graph('x^3 - 4x'))).toMatch(/^Graph: \$.*\^\{3\}.*\$$/)
    expect(mediaSummary(graph('x^'))).toBe('Graph: x^')
    expect(mediaSummary(graph('x', '2x', '3x'))).toMatch(/ …$/)
    expect(mediaSummary({ kind: 'image', src: '', alt: '' })).toBe('Bild fehlt noch')
    expect(mediaSummary({ kind: 'image', src: 'a', alt: 'Haus' })).toBe('Bild: Haus')
  })

  it('weitere Angaben', () => {
    const type = { hasAnswer: true, scored: true }
    expect(detailsSummary(q({}), type, 30)).toBe('30 s · 1.000 Punkte')
    expect(
      detailsSummary(
        q({ timeLimit: null, points: 500, tags: ['A', 'B'], explanation: 'x' }),
        type,
        30,
      ),
    ).toBe('ohne Zeitlimit · 500 Punkte · A, B · mit Erklärung')
    expect(detailsSummary(q({ timeLimit: 20 }), { hasAnswer: true, scored: false }, 30)).toBe(
      '20 s',
    )
  })
})
