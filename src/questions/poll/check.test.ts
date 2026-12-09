import { describe, expect, it } from 'vitest'
import { pollLogic } from './logic'
import { pollPublicPart } from './publicPart'
import { pollSchema } from './schema'

const q = pollSchema.parse({
  id: 'p',
  type: 'poll',
  prompt: 'Wie sicher fühlst du dich bei Symmetrie?',
  options: [
    { id: 'a', text: 'sehr sicher' },
    { id: 'b', text: 'geht so' },
    { id: 'c', text: 'unsicher' },
  ],
})

describe('poll', () => {
  it('publicPart gibt nur Texte weiter, Standard Einzelwahl', () => {
    expect(pollPublicPart(q)).toEqual({
      multi: false,
      options: q.options,
    })
  })

  it('keine Bewertung, keine Lösung', () => {
    expect(pollLogic.scored).toBe(false)
    expect(pollLogic.check(q, { selected: ['a'] })).toEqual({ correctness: 0 })
    expect(pollLogic.solution(q)).toBeNull()
  })

  it('Verteilung zählt jede Option einmal und ignoriert unbekannte', () => {
    expect(
      pollLogic.distributionKeys({ selected: ['a', 'a', 'x', 'c'] }, pollPublicPart(q)),
    ).toEqual(['a', 'c'])
  })

  it('leere Antwort ist ungültig, doppelte IDs im Quiz auch', () => {
    expect(pollLogic.answerSchema.safeParse({ selected: [] }).success).toBe(false)
    expect(
      pollSchema.safeParse({ ...q, options: [q.options[0], { id: 'a', text: 'x' }] }).success,
    ).toBe(false)
  })

  it('Zufallsantworten bei Mehrfachwahl nie leer', () => {
    const data = { ...pollPublicPart(q), multi: true }
    for (let i = 0; i < 20; i++) {
      expect(pollLogic.randomAnswer(data, Math.random).selected.length).toBeGreaterThan(0)
    }
  })
})
