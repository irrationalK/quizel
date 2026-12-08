import { describe, expect, it } from 'vitest'
import { mcCheck } from './check'
import { mcPublicPart } from './publicPart'
import { mcSchema, type McQuestion } from './schema'

const single = mcSchema.parse({
  id: 'q1',
  type: 'mc',
  prompt: 'Grenzverhalten?',
  options: [
    { id: 'a', text: '+∞', correct: false, feedback: 'Vorzeichen beachten.' },
    { id: 'b', text: '−∞', correct: true },
    { id: 'c', text: '0', correct: false },
  ],
}) as McQuestion

const multi = (partial: boolean) =>
  mcSchema.parse({
    id: 'q2',
    type: 'mc',
    prompt: 'Welche sind gerade?',
    multi: true,
    partial,
    options: [
      { id: 'a', text: '2', correct: true },
      { id: 'b', text: '4', correct: true },
      { id: 'c', text: '5', correct: false, feedback: '5 ist ungerade.' },
      { id: 'd', text: '7', correct: false },
    ],
  }) as McQuestion

describe('mc: Einzelwahl', () => {
  it('richtig = 1, falsch = 0', () => {
    expect(mcCheck(single, { selected: ['b'] })).toEqual({ correctness: 1 })
    expect(mcCheck(single, { selected: ['c'] })).toEqual({ correctness: 0 })
  })

  it('liefert die Rückmeldung der gewählten falschen Option', () => {
    expect(mcCheck(single, { selected: ['a'] })).toEqual({
      correctness: 0,
      feedback: 'Vorzeichen beachten.',
    })
  })

  it('mehrere Kreuze bei Einzelwahl zählen nicht', () => {
    expect(mcCheck(single, { selected: ['a', 'b'] }).correctness).toBe(0)
  })

  it('keine Auswahl und unbekannte IDs zählen nicht', () => {
    expect(mcCheck(single, { selected: [] }).correctness).toBe(0)
    expect(mcCheck(single, { selected: ['x'] }).correctness).toBe(0)
  })
})

describe('mc: Mehrfachwahl', () => {
  it('ohne partial: alles oder nichts', () => {
    expect(mcCheck(multi(false), { selected: ['a', 'b'] }).correctness).toBe(1)
    expect(mcCheck(multi(false), { selected: ['a'] }).correctness).toBe(0)
    expect(mcCheck(multi(false), { selected: ['a', 'b', 'd'] }).correctness).toBe(0)
  })

  it('mit partial: (richtig − falsch) / Anzahl richtige, mindestens 0', () => {
    expect(mcCheck(multi(true), { selected: ['a'] }).correctness).toBe(0.5)
    expect(mcCheck(multi(true), { selected: ['a', 'b', 'c'] }).correctness).toBe(0.5)
    expect(mcCheck(multi(true), { selected: ['a', 'c', 'd'] }).correctness).toBe(0)
  })

  it('doppelte IDs werden nur einmal gezählt', () => {
    expect(mcCheck(multi(true), { selected: ['a', 'a'] }).correctness).toBe(0.5)
  })
})

describe('mc: Schema', () => {
  it('verlangt mindestens eine richtige Antwort', () => {
    const r = mcSchema.safeParse({
      ...single,
      options: single.options.map((o) => ({ ...o, correct: false })),
    })
    expect(r.success).toBe(false)
  })

  it('verbietet mehrere richtige bei Einzelwahl', () => {
    const r = mcSchema.safeParse({
      ...single,
      options: single.options.map((o) => ({ ...o, correct: true })),
    })
    expect(r.success).toBe(false)
  })

  it('verlangt eindeutige Antwort-IDs', () => {
    const r = mcSchema.safeParse({
      ...single,
      options: single.options.map((o) => ({ ...o, id: 'a' })),
    })
    expect(r.success).toBe(false)
  })
})

describe('mc: publicPart', () => {
  it('enthält keine Lösung und keine Rückmeldung', () => {
    const pub = mcPublicPart(single)
    const json = JSON.stringify(pub)
    expect(json).not.toContain('correct')
    expect(json).not.toContain('feedback')
    expect(json).not.toContain('Vorzeichen')
    expect(pub.options.map((o) => o.id)).toEqual(['a', 'b', 'c'])
  })
})
