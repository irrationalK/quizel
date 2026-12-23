import { describe, expect, it } from 'vitest'
import { routeTitle } from './routeTitle'

describe('routeTitle', () => {
  it('nennt die Seite im Browser-Tab', () => {
    expect(routeTitle('/')).toBeNull()
    expect(routeTitle('/host')).toBe('Bibliothek')
    expect(routeTitle('/host/game/abc')).toBe('Beamer')
    expect(routeTitle('/host/game/abc/results')).toBe('Auswertung')
    expect(routeTitle('/host/hausaufgaben/kurs/c1')).toBe('Jahresübersicht')
    expect(routeTitle('/host/hausaufgaben/a1')).toBe('Hausaufgabe')
    expect(routeTitle('/host/quiz/q1/start')).toBe('Spiel einrichten')
    expect(routeTitle('/unbekannt')).toBeNull()
  })
})
