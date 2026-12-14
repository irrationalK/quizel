import { describe, expect, it } from 'vitest'
import { courseCodes, parseMembers, validateCourseList } from './courses'

describe('Kurslisten', () => {
  it('Namen aus Freitext: eine Zeile pro Person', () => {
    expect(parseMembers('Lena M.\n  Tom   K. \n\nAli B.;Mia')).toEqual([
      'Lena M.',
      'Tom K.',
      'Ali B.',
      'Mia',
    ])
  })

  it('Namen sortiert und ohne Doppelte', () => {
    expect(courseCodes(['Tom', 'ali', 'Tom', ' '])).toEqual(['ali', 'Tom'])
  })

  it('prüft Name, leere Liste, Länge und Doppelte', () => {
    expect(validateCourseList('', [])).toEqual([
      'Bitte gib der Liste einen Namen.',
      'Die Liste enthält noch keine Namen.',
    ])
    expect(validateCourseList('EF', ['Lena', 'lena', 'x'.repeat(21)])).toEqual([
      '„lena“ steht doppelt in der Liste.',
      `„${'x'.repeat(21)}“ ist zu lang (höchstens 20 Zeichen).`,
    ])
    expect(validateCourseList('EF', ['Lena M.', 'Tom K.'])).toEqual([])
  })
})
