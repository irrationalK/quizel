import { describe, expect, it } from 'vitest'
import { finderrorCheck } from './check'
import { finderrorLogic } from './logic'
import { finderrorPublicPart } from './publicPart'
import { finderrorSchema } from './schema'

const q = finderrorSchema.parse({
  id: 'f',
  type: 'finderror',
  prompt: 'Wo steckt der erste Fehler?',
  lines: [
    { text: '$x^3 - 4x = 0$' },
    { text: '$x(x^2 - 4) = 0$', feedback: 'Das Ausklammern ist richtig.' },
    { text: '$x^2 = 4$', feedback: 'Hier geht die Lösung $x = 0$ verloren.' },
    { text: '$x = \\pm 2$' },
  ],
  errorLine: 2,
})

describe('finderror', () => {
  it('richtige Zeile = 1 mit Rückmeldung der Zeile', () => {
    expect(finderrorCheck(q, { line: 2 })).toEqual({
      correctness: 1,
      feedback: 'Hier geht die Lösung $x = 0$ verloren.',
    })
  })

  it('falsche Zeile = 0, Rückmeldung der getippten Zeile bzw. keine', () => {
    expect(finderrorCheck(q, { line: 1 })).toEqual({
      correctness: 0,
      feedback: 'Das Ausklammern ist richtig.',
    })
    expect(finderrorCheck(q, { line: 3 })).toEqual({ correctness: 0 })
  })

  it('publicPart verrät weder Fehlerzeile noch Rückmeldungen', () => {
    const pub = finderrorPublicPart(q)
    expect(pub).toEqual({ lines: q.lines.map((l) => l.text) })
    expect(JSON.stringify(pub)).not.toContain('feedback')
    expect(JSON.stringify(pub)).not.toContain('verloren')
  })

  it('errorLine muss eine vorhandene Zeile sein', () => {
    const r = finderrorSchema.safeParse({ ...q, errorLine: 4 })
    expect(r.success).toBe(false)
    expect(finderrorSchema.safeParse({ ...q, errorLine: -1 }).success).toBe(false)
  })

  it('Verteilung ignoriert Zeilen außerhalb der Rechnung', () => {
    const data = finderrorPublicPart(q)
    expect(finderrorLogic.distributionKeys({ line: 3 }, data)).toEqual(['3'])
    expect(finderrorLogic.distributionKeys({ line: 9 }, data)).toEqual([])
  })

  it('simulierte Fehlantworten treffen nie die Fehlerzeile', () => {
    for (let i = 0; i < 30; i++) {
      expect(finderrorLogic.sampleAnswer(q, false, Math.random).line).not.toBe(2)
    }
    expect(finderrorLogic.sampleAnswer(q, true, Math.random)).toEqual({ line: 2 })
  })
})
