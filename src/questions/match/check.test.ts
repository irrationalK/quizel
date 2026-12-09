import { describe, expect, it } from 'vitest'
import { matchCheck, matchSolution } from './check'
import { matchLogic } from './logic'
import { matchPublicPart } from './publicPart'
import { matchSchema } from './schema'

const graph = (term: string) => ({
  kind: 'graph' as const,
  viewport: [-3, 3, -3, 3] as [number, number, number, number],
  functions: [{ term }],
})

// Paare absichtlich so, dass die Reihenfolge rechts nach Inhalt NICHT der Paar-Reihenfolge entspricht
const q = matchSchema.parse({
  id: 'm',
  type: 'match',
  prompt: 'Ordne zu.',
  pairs: [
    { left: { text: '$x^2$' }, right: { text: 'C: achsensymmetrisch' } },
    { left: { text: '$x^3$' }, right: { text: 'A: punktsymmetrisch' } },
    { left: { text: '$x^2 + x$' }, right: { text: 'B: keine Symmetrie' } },
  ],
})

describe('match', () => {
  it('publicPart: rechts nach Inhalt sortiert, verrät keine Paare', () => {
    const pub = matchPublicPart(q)
    expect(pub.left.map((c) => c.text)).toEqual(['$x^2$', '$x^3$', '$x^2 + x$'])
    expect(pub.right.map((c) => c.text)).toEqual([
      'A: punktsymmetrisch',
      'B: keine Symmetrie',
      'C: achsensymmetrisch',
    ])
    // gleiche Paare in anderer Reihenfolge → gleiche rechte Spalte
    const reversed = matchSchema.parse({ ...q, pairs: [...q.pairs].reverse() })
    expect(matchPublicPart(reversed).right).toEqual(pub.right)
  })

  it('Lösung: Index rechts (öffentlich) je linkem Element', () => {
    expect(matchSolution(q)).toEqual([2, 0, 1])
  })

  it('alles richtig = 1, sonst ohne partial 0', () => {
    expect(
      matchCheck(q, {
        pairs: [
          [0, 2],
          [1, 0],
          [2, 1],
        ],
      }),
    ).toEqual({ correctness: 1 })
    expect(
      matchCheck(q, {
        pairs: [
          [0, 2],
          [1, 1],
          [2, 0],
        ],
      }),
    ).toEqual({ correctness: 0 })
    expect(matchCheck(q, { pairs: [] })).toEqual({ correctness: 0 })
  })

  it('mit partial: Anteil richtiger Paare, unvollständige Antworten möglich', () => {
    const p = { ...q, partial: true }
    expect(
      matchCheck(p, {
        pairs: [
          [0, 2],
          [1, 1],
          [2, 0],
        ],
      }).correctness,
    ).toBeCloseTo(1 / 3)
    expect(
      matchCheck(p, {
        pairs: [
          [0, 2],
          [1, 0],
        ],
      }).correctness,
    ).toBeCloseTo(2 / 3)
  })

  it('Antwort mit doppelt verwendetem Element ist ungültig', () => {
    expect(
      matchLogic.answerSchema.safeParse({
        pairs: [
          [0, 1],
          [1, 1],
        ],
      }).success,
    ).toBe(false)
    expect(
      matchLogic.answerSchema.safeParse({
        pairs: [
          [0, 1],
          [0, 2],
        ],
      }).success,
    ).toBe(false)
    expect(
      matchLogic.answerSchema.safeParse({
        pairs: [
          [0, 1],
          [1, 2],
        ],
      }).success,
    ).toBe(true)
  })

  it('Graphen als Inhalt; Inhalt braucht Text oder Graph', () => {
    const g = matchSchema.safeParse({
      ...q,
      pairs: [
        { left: { text: '$x^2$' }, right: { graph: graph('x^2') } },
        { left: { text: '$-x^2$' }, right: { graph: graph('-x^2') } },
      ],
    })
    expect(g.success).toBe(true)
    expect(
      matchSchema.safeParse({ ...q, pairs: [{ left: {}, right: { text: 'a' } }, q.pairs[1]] })
        .success,
    ).toBe(false)
    expect(matchSchema.safeParse({ ...q, pairs: [q.pairs[0]] }).success).toBe(false)
  })

  it('simulierte Antworten: richtig = 1, falsch < 1', () => {
    for (let i = 0; i < 20; i++) {
      expect(matchCheck(q, matchLogic.sampleAnswer(q, true, Math.random)).correctness).toBe(1)
      expect(matchCheck(q, matchLogic.sampleAnswer(q, false, Math.random)).correctness).toBe(0)
    }
  })

  it('Verteilung je Paar', () => {
    expect(
      matchLogic.distributionKeys(
        {
          pairs: [
            [0, 2],
            [1, 0],
          ],
        },
        matchPublicPart(q),
      ),
    ).toEqual(['0-2', '1-0'])
  })
})
