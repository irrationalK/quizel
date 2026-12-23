import { describe, expect, it } from 'vitest'
import { daysUntil, deletionNote, timeLeft } from './timeLeft'

const at = (d: number, h = 12) => new Date(2027, 0, d, h).toISOString()
const now = new Date(2027, 0, 10, 23, 30)

describe('Restzeit in Kalendertagen', () => {
  it('zählt Tage, nicht 24-Stunden-Schritte', () => {
    expect(daysUntil(at(11, 0), now)).toBe(1)
    expect(daysUntil(at(10, 1), now)).toBe(0)
    expect(daysUntil(at(8), now)).toBe(-2)
  })

  it('auch über die Zeitumstellung', () => {
    expect(
      daysUntil(new Date(2027, 2, 29, 0, 30).toISOString(), new Date(2027, 2, 27, 23, 30)),
    ).toBe(2)
  })

  it('Texte', () => {
    expect(timeLeft(at(23), now)).toBe('noch 13 Tage')
    expect(timeLeft(at(11), now)).toBe('noch 1 Tag')
    expect(timeLeft(at(10), now)).toBe('heute')
    expect(deletionNote(at(23), now)).toBe('wird in 13 Tagen gelöscht')
    expect(deletionNote(at(11), now)).toBe('wird morgen gelöscht')
    expect(deletionNote(at(9), now)).toBe('wird heute gelöscht')
  })
})
