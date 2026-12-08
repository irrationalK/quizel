import { describe, expect, it } from 'vitest'
import { truefalseCheck } from './check'
import { truefalsePublicPart } from './publicPart'
import { truefalseSchema } from './schema'

const q = truefalseSchema.parse({
  id: 'q1',
  type: 'truefalse',
  prompt: 'Jede Funktion 3. Grades hat 3 Nullstellen.',
  correct: false,
  feedbackWrong: 'Gegenbeispiel: x³ + 1 hat nur eine Nullstelle.',
})

describe('truefalse', () => {
  it('prüft richtig und falsch', () => {
    expect(truefalseCheck(q, { value: false })).toEqual({ correctness: 1 })
    expect(truefalseCheck(q, { value: true })).toEqual({
      correctness: 0,
      feedback: 'Gegenbeispiel: x³ + 1 hat nur eine Nullstelle.',
    })
  })

  it('publicPart verrät die Lösung nicht', () => {
    expect(truefalsePublicPart(q)).toEqual({})
  })

  it('verlangt die Angabe der Lösung', () => {
    expect(truefalseSchema.safeParse({ id: 'x', type: 'truefalse', prompt: '?' }).success).toBe(
      false,
    )
  })
})
