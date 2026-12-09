import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ChoiceCounts } from './ChoiceCounts'

const rows = [
  {
    key: 'r1',
    label: 'x^2',
    chips: [
      { key: 'a', label: 'achsensymmetrisch', count: 5, correct: true },
      { key: 'p', label: 'punktsymmetrisch', count: 2, mine: true },
      { key: 'k', label: 'keine', count: 0 },
    ],
  },
]

describe('ChoiceCounts', () => {
  it('zeigt Spaltenköpfe, Anzahl und Prozent', () => {
    render(<ChoiceCounts rows={rows} />)
    expect(
      screen.getByText('achsensymmetrisch', { selector: 'span[class*="colLabel"]' }),
    ).toBeTruthy()
    expect(screen.getByText('71 %')).toBeTruthy()
    expect(screen.getByText('29 %')).toBeTruthy()
  })

  it('markiert die meisten Stimmen und blasst Wahlen ohne Stimme ab', () => {
    const { container } = render(<ChoiceCounts rows={rows} />)
    const chips = container.querySelectorAll('[style*="--share"]')
    expect(chips[0].className).toMatch(/top/)
    expect(chips[2].className).toMatch(/zero/)
  })

  it('färbt die eigene falsche Wahl bei der Auflösung rot', () => {
    const { container } = render(<ChoiceCounts rows={rows} reveal />)
    expect(screen.getByText('✗ deine Wahl')).toBeTruthy()
    const chips = container.querySelectorAll('[style*="--share"]')
    expect(chips[1].className).toMatch(/mineWrong/)
    expect(chips[0].className).toMatch(/correct/)
  })

  it('eigene richtige Wahl bleibt grün ohne ✗', () => {
    const mineRight = [
      { ...rows[0], chips: rows[0].chips.map((c) => ({ ...c, mine: c.key === 'a' })) },
    ]
    render(<ChoiceCounts rows={mineRight} reveal />)
    expect(screen.getByText('✓ deine Wahl')).toBeTruthy()
    expect(screen.queryByText('✗ deine Wahl')).toBeNull()
  })
})
