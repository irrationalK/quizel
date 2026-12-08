import { describe, expect, it } from 'vitest'
import {
  correctedNow,
  estimateClockOffset,
  offsetFromSample,
  parseServerTimestamp,
  remainingMs,
} from './clock'

describe('parseServerTimestamp', () => {
  it('liest ISO mit Millisekunden', () => {
    expect(parseServerTimestamp('2026-12-08T10:00:00.123Z')).toBe(
      Date.UTC(2026, 11, 8, 10, 0, 0, 123),
    )
  })

  it('kürzt Mikrosekunden von Postgres', () => {
    expect(parseServerTimestamp('2026-12-08T10:00:00.123456+00:00')).toBe(
      Date.UTC(2026, 11, 8, 10, 0, 0, 123),
    )
  })

  it('akzeptiert Leerzeichen und Kurz-Offset', () => {
    expect(parseServerTimestamp('2026-12-08 11:00:00.5+01')).toBe(
      Date.UTC(2026, 11, 8, 10, 0, 0, 500),
    )
  })

  it('akzeptiert Zeitstempel ohne Nachkommastellen', () => {
    expect(parseServerTimestamp('2026-12-08T10:00:00+00:00')).toBe(Date.UTC(2026, 11, 8, 10))
  })

  it('wirft bei Unsinn', () => {
    expect(() => parseServerTimestamp('gestern')).toThrow()
  })
})

describe('Uhrabweichung', () => {
  it('bezieht die Serverzeit auf die Mitte der Laufzeit', () => {
    // Gerät geht 1000 ms nach; Laufzeit 200 ms
    expect(offsetFromSample({ sentAt: 0, receivedAt: 200, serverTime: 1100 })).toBe(1000)
  })

  it('nutzt die Messung mit der kürzesten Laufzeit', () => {
    const offset = estimateClockOffset([
      { sentAt: 0, receivedAt: 900, serverTime: 2000 }, // langsam, ungenau
      { sentAt: 1000, receivedAt: 1040, serverTime: 1520 }, // schnell → 500
      { sentAt: 2000, receivedAt: 2300, serverTime: 2700 },
    ])
    expect(offset).toBe(500)
  })

  it('wirft ohne Messungen', () => {
    expect(() => estimateClockOffset([])).toThrow()
  })

  it('korrigiert die lokale Zeit', () => {
    expect(correctedNow(-250, 10_000)).toBe(9_750)
  })

  it('berechnet die Restzeit und wird nie negativ', () => {
    expect(remainingMs(30_000, 1_000, 20_000)).toBe(9_000)
    expect(remainingMs(30_000, 1_000, 40_000)).toBe(0)
  })
})
