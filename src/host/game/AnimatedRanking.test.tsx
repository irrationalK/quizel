import { act, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AnimatedRanking, type RankingRow } from './AnimatedRanking'

const rows: RankingRow[] = [
  { key: 'b', rank: 1, score: 900, previousRank: 2, previousScore: 400, label: 'Ben' },
  { key: 'a', rank: 2, score: 600, previousRank: 1, previousScore: 600, label: 'Anna' },
  { key: 'c', rank: 3, score: 500, previousRank: 3, previousScore: 0, label: 'Cleo' },
]

const posOf = (name: string) =>
  (screen.getByText(name).closest('li') as HTMLElement).style.getPropertyValue('--pos')

describe('AnimatedRanking', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('alter Stand → Punkte dazu → neue Reihenfolge', async () => {
    render(<AnimatedRanking label="Rangliste" rows={rows} />)
    const list = screen.getByRole('list', { name: 'Rangliste' })
    // vorher: Anna vorne mit 600, Ben mit 400
    expect(posOf('Anna')).toBe('0')
    expect(posOf('Ben')).toBe('1')
    expect(within(list).queryByText('+500')).toBeNull()
    expect(screen.getByText('Ben').closest('li')?.textContent).toBe('2.Ben400')

    await act(async () => vi.advanceTimersByTime(1000))
    expect(screen.getAllByText('+500')).toHaveLength(2) // Ben und Cleo
    expect(screen.queryByText('+0')).toBeNull() // Anna hat nichts dazubekommen
    expect(posOf('Anna')).toBe('0')

    await act(async () => vi.advanceTimersByTime(2500))
    expect(posOf('Ben')).toBe('0')
    expect(posOf('Anna')).toBe('1')
    expect(screen.getByText('Ben').closest('li')?.textContent).toBe('1.Ben+500900')
  })

  it('ohne vorherigen Stand sofort der Endstand', () => {
    render(
      <AnimatedRanking
        label="Rangliste"
        rows={rows.map(({ previousRank: _r, previousScore: _s, ...r }) => r)}
      />,
    )
    expect(posOf('Ben')).toBe('0')
    expect(screen.getByText('Ben').closest('li')?.textContent).toBe('1.Ben900')
  })

  it('wer aus den sichtbaren Plätzen rutscht, wird ausgeblendet', async () => {
    render(<AnimatedRanking label="Rangliste" rows={rows} limit={2} />)
    const cleo = screen.getByText('Cleo').closest('li')!
    expect(cleo.getAttribute('aria-hidden')).toBe('true')
    const anna = screen.getByText('Anna').closest('li')!
    expect(anna.getAttribute('aria-hidden')).toBeNull()
    await act(async () => vi.advanceTimersByTime(3500))
    expect(anna.getAttribute('aria-hidden')).toBeNull() // Platz 2 bleibt sichtbar
  })
})
