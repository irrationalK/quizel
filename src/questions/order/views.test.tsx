import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { PublicQuestion, RevealInfo } from '../../core/types'
import { OrderHostView } from './HostView'
import { sequenceLabel } from './letters'
import { OrderPlayerView } from './PlayerView'
import { OrderRevealView } from './RevealView'
import type { OrderPublic } from './schema'

const data: OrderPublic = {
  items: [
    { id: 'c', text: 'drittens' },
    { id: 'a', text: 'erstens' },
    { id: 'b', text: 'zweitens' },
  ],
}
const question = {
  index: 0,
  id: 'q',
  type: 'order',
  prompt: '',
  tags: [],
  timeLimit: 30,
  points: 1000,
  data,
} as PublicQuestion

describe('order-Ansichten', () => {
  it('sortiert per Pfeil-Buttons und gibt ab', () => {
    const onSubmit = vi.fn()
    render(
      <OrderPlayerView
        question={question}
        data={data}
        showPrompt
        shuffleSeed={null}
        disabled={false}
        onSubmit={onSubmit}
      />,
    )
    // A = drittens nach ganz unten
    fireEvent.click(screen.getByRole('button', { name: 'A nach unten' }))
    fireEvent.click(screen.getByRole('button', { name: 'A nach unten' }))
    expect(
      (screen.getByRole('button', { name: 'A nach unten' }) as HTMLButtonElement).disabled,
    ).toBe(true)
    expect(
      (screen.getByRole('button', { name: 'B nach oben' }) as HTMLButtonElement).disabled,
    ).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Abgeben' }))
    expect(onSubmit).toHaveBeenCalledWith({ order: ['a', 'b', 'c'] })
  })

  it('Beamer zeigt häufige Reihenfolgen ohne Lösung', () => {
    render(
      <OrderHostView
        question={question}
        data={data}
        distribution={{ counts: { 'seq:a,b,c': 4, 'seq:b,a,c': 2, 'pos:0:a': 4 }, total: 6 }}
      />,
    )
    expect(screen.getByText('B → C → A')).toBeTruthy()
    expect(screen.getByText('C → B → A')).toBeTruthy()
    expect(screen.queryByText(/richtig/)).toBeNull()
  })

  it('Auflösung am Handy zeigt je Platz richtig oder falsch', () => {
    const reveal: RevealInfo = {
      index: 0,
      solution: ['a', 'b', 'c'],
      distribution: {
        counts: { 'pos:0:a': 3, 'pos:1:b': 1, 'pos:2:c': 4 },
        total: 4,
      },
      correctShare: 0.25,
    }
    render(
      <OrderRevealView
        question={question}
        data={data}
        reveal={reveal}
        myAnswer={{ order: ['a', 'c', 'b'] }}
        compact
      />,
    )
    expect(screen.getAllByLabelText('richtig')).toHaveLength(1)
    expect(screen.getAllByLabelText('falsch')).toHaveLength(2)
    expect(screen.getByText(/bei dir: A/)).toBeTruthy()
  })

  it('Auflösung am Beamer zeigt Anteile je Position', () => {
    const reveal: RevealInfo = {
      index: 0,
      solution: ['a', 'b', 'c'],
      distribution: { counts: { 'pos:0:a': 3, 'pos:1:b': 1, 'pos:2:c': 4 }, total: 4 },
      correctShare: 0.25,
    }
    render(<OrderRevealView question={question} data={data} reveal={reveal} />)
    expect(screen.getByText('75 %')).toBeTruthy()
    expect(screen.getByText('100 %')).toBeTruthy()
  })

  it('beschriftet Reihenfolgen mit Buchstaben', () => {
    expect(sequenceLabel(data, 'seq:a,b,c')).toBe('B → C → A')
  })
})
