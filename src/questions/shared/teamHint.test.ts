import { describe, expect, it } from 'vitest'
import { getLogic } from '../logicRegistry'

/** Teamrunde: typabhängige Zusammenfassung der Antworten aus Runde 1 (CLAUDE.md 6.6) */
describe('teamHint je Aufgabentyp', () => {
  it('truefalse zählt je Wert', () => {
    const hint = getLogic('truefalse')!.teamHint!(
      [{ value: true }, { value: false }, { value: true }],
      {},
    )
    expect(hint).toEqual({ counts: { true: 2, false: 1 } })
  })

  it('number fasst gleiche Werte mit Feldnamen zusammen', () => {
    const data = {
      fields: [
        { label: 'x₁', kind: 'number' },
        { label: 'x₂', kind: 'number' },
      ],
      unordered: false,
      allowNone: true,
    }
    const hint = getLogic('number')!.teamHint!(
      [{ values: [2, -2] }, { values: [2, -2] }, { values: [2, 2] }, { none: true }],
      data,
    )
    expect(hint.values).toEqual([
      { label: 'x₁ = 2; x₂ = −2', count: 2 },
      { label: 'keine Lösung', count: 1 },
      { label: 'x₁ = 2; x₂ = 2', count: 1 },
    ])
  })

  it('number ohne feste Reihenfolge: gleiche Mengen zusammen', () => {
    const data = { fields: [{ label: 'x₁' }, { label: 'x₂' }], unordered: true, allowNone: false }
    const hint = getLogic('number')!.teamHint!([{ values: [2, -2] }, { values: [-2, 2] }], data)
    expect(hint.values).toHaveLength(1)
    expect(hint.values![0].count).toBe(2)
  })

  it('slider zeigt eingerastete Werte', () => {
    const hint = getLogic('slider')!.teamHint!([{ value: 1.04 }, { value: 1 }, { value: -0.5 }], {
      min: -2,
      max: 2,
      step: 0.1,
    })
    expect(hint.values).toEqual([
      { label: '1', count: 2 },
      { label: '−0,5', count: 1 },
    ])
  })

  it('finderror zeigt Zeilen (1-basiert)', () => {
    const hint = getLogic('finderror')!.teamHint!([{ line: 2 }, { line: 2 }, { line: 0 }], {
      lines: ['a', 'b', 'c'],
    })
    expect(hint.values).toEqual([
      { label: 'Zeile 3', count: 2 },
      { label: 'Zeile 1', count: 1 },
    ])
  })

  it('pin sammelt alle Pins (höchstens maxPins je Antwort)', () => {
    const hint = getLogic('pin')!.teamHint!(
      [
        {
          pins: [
            { x: 1, y: 2 },
            { x: 3, y: 4 },
          ],
        },
        { pins: [{ x: 0.123456, y: 0 }] },
      ],
      { maxPins: 1 },
    )
    expect(hint.pins).toEqual([
      { x: 1, y: 2 },
      { x: 0.1235, y: 0 },
    ])
  })

  it('order, match und categorize zeigen nur „einig“ bzw. Anzahl', () => {
    for (const type of ['order', 'match', 'categorize'] as const) {
      expect(getLogic(type)!.teamHint).toBeUndefined()
    }
  })
})
