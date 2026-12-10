import { describe, expect, it } from 'vitest'
import type { GameRow } from './backend'
import { isOlderGame } from './gameOrder'

const base = {
  id: 'g1',
  status: 'question',
  currentIndex: 1,
  round: 1,
  phaseStartedAt: '2026-12-09T10:00:05.000Z',
} as GameRow

describe('isOlderGame', () => {
  it('nimmt den ersten Stand immer an', () => {
    expect(isOlderGame(base, null)).toBe(false)
  })
  it('erkennt einen älteren Phasenbeginn', () => {
    const old = { ...base, status: 'reveal', phaseStartedAt: '2026-12-09T10:00:01.000Z' } as GameRow
    expect(isOlderGame(old, base)).toBe(true)
    expect(isOlderGame(base, old)).toBe(false)
  })
  it('nutzt bei gleicher Zeit die Ablaufreihenfolge', () => {
    const finished = { ...base, status: 'finished' } as GameRow
    expect(isOlderGame(base, finished)).toBe(true)
    expect(isOlderGame(finished, base)).toBe(false)
    const next = { ...base, currentIndex: 2, status: 'lobby' } as GameRow
    expect(isOlderGame(base, next)).toBe(true)
  })
  it('Spielende nach Runde 2 einer Teamrunde ist nie älter (gleiche Zeit)', () => {
    const reveal = { ...base, status: 'reveal', round: 2 } as GameRow
    const finished = { ...base, status: 'finished', round: 1 } as GameRow
    expect(isOlderGame(finished, reveal)).toBe(false)
    expect(isOlderGame(reveal, finished)).toBe(true)
  })
  it('nimmt Änderungen innerhalb derselben Phase an (z. B. Einstellungen)', () => {
    expect(isOlderGame({ ...base, settings: { scoring: false } } as GameRow, base)).toBe(false)
  })
})
