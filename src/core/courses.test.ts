import { describe, expect, it } from 'vitest'
import { courseCodes, parseMembers, validateCourseList } from './courses'

describe('Kurslisten', () => {
  it('Namen aus Freitext: eine Zeile pro Person', () => {
    expect(parseMembers('Albert E.\n  Carl   G. \n\nAlan T.;Ada')).toEqual([
      'Albert E.',
      'Carl G.',
      'Alan T.',
      'Ada',
    ])
  })

  it('Namen sortiert und ohne Doppelte', () => {
    expect(courseCodes(['Carl', 'alan', 'Carl', ' '])).toEqual(['alan', 'Carl'])
  })

  it('prüft Name, leere Liste, Länge und Doppelte', () => {
    expect(validateCourseList('', [])).toEqual([
      'Bitte gib der Liste einen Namen.',
      'Die Liste enthält noch keine Namen.',
    ])
    expect(validateCourseList('EF', ['Albert', 'albert', 'x'.repeat(21)])).toEqual([
      '„albert“ steht doppelt in der Liste.',
      `„${'x'.repeat(21)}“ ist zu lang (höchstens 20 Zeichen).`,
    ])
    expect(validateCourseList('EF', ['Albert E.', 'Carl G.'])).toEqual([])
  })
})
