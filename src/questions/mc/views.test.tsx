import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { PublicQuestion } from '../../core/types'
import { McPlayerView } from './PlayerView'
import { McRevealView } from './RevealView'
import type { McPublic } from './schema'

const data: McPublic = {
  multi: false,
  options: [
    { id: 'a', text: 'drei' },
    { id: 'b', text: 'vier' },
  ],
}
const question = {
  index: 0,
  id: 'q',
  type: 'mc',
  prompt: '',
  tags: [],
  timeLimit: 30,
  points: 1000,
  data,
} as PublicQuestion

describe('mc-Ansichten', () => {
  it('Einzelwahl gibt beim Antippen sofort ab', () => {
    const onSubmit = vi.fn()
    render(
      <McPlayerView
        question={question}
        data={data}
        showPrompt
        shuffleSeed={null}
        disabled={false}
        onSubmit={onSubmit}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: /vier/ }))
    expect(onSubmit).toHaveBeenCalledWith({ selected: ['b'] })
  })

  it('Mehrfachwahl braucht „Abgeben“', () => {
    const onSubmit = vi.fn()
    const multi = { ...data, multi: true }
    render(
      <McPlayerView
        question={question}
        data={multi}
        showPrompt
        shuffleSeed={null}
        disabled={false}
        onSubmit={onSubmit}
      />,
    )
    const submit = screen.getByRole('button', { name: 'Abgeben' }) as HTMLButtonElement
    expect(submit.disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: /drei/ }))
    fireEvent.click(screen.getByRole('button', { name: /vier/ }))
    fireEvent.click(submit)
    expect(onSubmit).toHaveBeenCalledWith({ selected: ['a', 'b'] })
  })

  it('ohne Frage am Gerät nur Buchstaben und Formen', () => {
    render(
      <McPlayerView
        question={question}
        data={data}
        showPrompt={false}
        shuffleSeed={null}
        disabled={false}
        onSubmit={() => undefined}
      />,
    )
    expect(screen.queryByText('vier')).toBeNull()
    expect(screen.getByText('B')).toBeTruthy()
  })

  it('Auflösung markiert richtige Antwort und eigene Wahl', () => {
    render(
      <McRevealView
        question={question}
        data={data}
        reveal={{
          index: 0,
          solution: ['b'],
          distribution: { counts: { a: 3, b: 5 }, total: 8 },
          correctShare: 5 / 8,
        }}
        myAnswer={{ selected: ['a'] }}
      />,
    )
    expect(screen.getByText('✓ richtig')).toBeTruthy()
    // eigene falsche Wahl: rot mit ✗
    expect(screen.getByText('✗ deine Wahl')).toBeTruthy()
    expect(screen.getByText('5')).toBeTruthy()
  })

  it('eigene richtige Wahl wird grün mit ✓ markiert', () => {
    const { container } = render(
      <McRevealView
        question={question}
        data={data}
        reveal={{
          index: 0,
          solution: ['b'],
          distribution: { counts: { a: 3, b: 5 }, total: 8 },
          correctShare: 5 / 8,
        }}
        myAnswer={{ selected: ['b'] }}
      />,
    )
    expect(screen.getByText('✓ deine Wahl')).toBeTruthy()
    expect(screen.queryByText('✗ deine Wahl')).toBeNull()
    expect(container.querySelector('[class*="mineRight"]')).not.toBeNull()
  })
})
