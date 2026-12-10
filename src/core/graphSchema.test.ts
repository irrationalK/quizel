import { describe, expect, it } from 'vitest'
import { parseQuizFile } from './quizSchema'
import { graphSchema } from './questionBase'

const geometry = {
  kind: 'graph',
  viewport: [0, 8, 0, 6],
  axes: false,
  functions: [],
  segments: [{ from: [1, 0], to: [1, 4], dashed: true, label: 'h' }],
  polygons: [
    {
      points: [
        [2, 1],
        [6, 1],
        [6, 4],
        [2, 4],
      ],
      fill: true,
      label: 'R',
    },
  ],
}

describe('Graph mit Strecken und Vielecken', () => {
  it('akzeptiert Strecken, Vielecke und Graphen ohne Achsen', () => {
    expect(graphSchema.safeParse(geometry).success).toBe(true)
  })

  it('verlangt mindestens 3 Ecken je Vieleck', () => {
    const r = graphSchema.safeParse({
      ...geometry,
      polygons: [
        {
          points: [
            [0, 0],
            [1, 1],
          ],
        },
      ],
    })
    expect(r.success).toBe(false)
    if (!r.success)
      expect(r.error.issues[0].message).toBe('Ein Vieleck braucht mindestens 3 Ecken.')
  })

  it('lehnt Strecken ohne Endpunkt ab', () => {
    expect(graphSchema.safeParse({ ...geometry, segments: [{ from: [0, 0] }] }).success).toBe(false)
  })

  it('läuft als Bild einer Frage durch Import und Export', () => {
    const r = parseQuizFile({
      format: 'quizel',
      version: 1,
      title: 'Geometrie',
      questions: [
        {
          id: 'q1',
          type: 'truefalse',
          prompt: 'Ist $R$ ein Quadrat?',
          correct: false,
          media: geometry,
        },
      ],
    })
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.value.questions[0].media).toEqual(geometry)
  })
})
