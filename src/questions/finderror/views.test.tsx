import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { PublicQuestion, RevealInfo } from '../../core/types'
import { FinderrorHostView } from './HostView'
import { FinderrorPlayerView } from './PlayerView'
import { FinderrorRevealView } from './RevealView'
import type { FinderrorPublic } from './schema'

const data: FinderrorPublic = { lines: ['a = 1', 'b = 2', 'c = 4'] }
const question = {
  index: 0,
  id: 'f',
  type: 'finderror',
  prompt: '',
  tags: [],
  data,
} as never as PublicQuestion

describe('finderror-Ansichten', () => {
  it('Zeile antippen, dann abgeben', () => {
    const onSubmit = vi.fn()
    render(
      <FinderrorPlayerView
        question={question}
        data={data}
        showPrompt
        shuffleSeed={null}
        disabled={false}
        onSubmit={onSubmit}
      />,
    )
    const submit = screen.getByRole('button', { name: 'Abgeben' }) as HTMLButtonElement
    expect(submit.disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Zeile 3' }))
    expect(screen.getByRole('button', { name: 'Zeile 3' }).getAttribute('aria-pressed')).toBe(
      'true',
    )
    fireEvent.click(submit)
    expect(onSubmit).toHaveBeenCalledWith({ line: 2 })
  })

  it('Beamer: Verteilung je Zeile mit Nummer', () => {
    render(
      <FinderrorHostView
        question={question}
        data={data}
        distribution={{ counts: { '1': 4 }, total: 5 }}
      />,
    )
    expect(screen.getByText('4')).toBeTruthy()
    expect(screen.getByText('2')).toBeTruthy() // Zeilennummer
  })

  it('Auflösung markiert die Fehlerzeile und die eigene Wahl', () => {
    const reveal: RevealInfo = {
      index: 0,
      solution: 1,
      distribution: { counts: { '0': 1, '1': 2 }, total: 3 },
      correctShare: 2 / 3,
    }
    render(
      <FinderrorRevealView
        question={question}
        data={data}
        reveal={reveal}
        myAnswer={{ line: 0 }}
      />,
    )
    expect(screen.getByText('✓ hier ist der Fehler').closest('li')?.textContent).toContain('b = 2')
    expect(screen.getByText(/deine Wahl/).closest('li')?.textContent).toContain('a = 1')
  })
})
