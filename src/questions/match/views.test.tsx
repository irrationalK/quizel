import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { PublicQuestion } from '../../core/types'
import { MatchPlayerView } from './PlayerView'
import type { MatchPublic } from './schema'

const data: MatchPublic = {
  left: [{ text: 'eins' }, { text: 'zwei' }, { text: 'drei' }],
  right: [{ text: 'one' }, { text: 'three' }, { text: 'two' }],
}
const question = {
  index: 0,
  id: 'm',
  type: 'match',
  prompt: '',
  tags: [],
  data,
} as never as PublicQuestion

function setup() {
  const onSubmit = vi.fn()
  render(
    <MatchPlayerView
      question={question}
      data={data}
      showPrompt
      shuffleSeed={null}
      disabled={false}
      onSubmit={onSubmit}
    />,
  )
  return onSubmit
}

describe('match-Ansicht', () => {
  it('links, dann rechts antippen verbindet; Abgeben sendet die Paare', () => {
    const onSubmit = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Links 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Rechts A' }))
    fireEvent.click(screen.getByRole('button', { name: 'Rechts C' })) // zuerst rechts …
    fireEvent.click(screen.getByRole('button', { name: 'Links 2' })) // … dann links
    expect(screen.getByRole('button', { name: /Abgeben \(2\/3\)/ })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Links 1' }).textContent).toContain('→ A')
    fireEvent.click(screen.getByRole('button', { name: /Abgeben/ }))
    expect(onSubmit).toHaveBeenCalledWith({
      pairs: [
        [0, 0],
        [1, 2],
      ],
    })
  })

  it('neu verbinden ersetzt, rechts antippen löst', () => {
    const onSubmit = setup()
    fireEvent.click(screen.getByRole('button', { name: 'Links 1' }))
    fireEvent.click(screen.getByRole('button', { name: 'Rechts A' }))
    fireEvent.click(screen.getByRole('button', { name: 'Links 2' }))
    fireEvent.click(screen.getByRole('button', { name: 'Rechts A' })) // A gehört jetzt zu 2
    expect(screen.getByRole('button', { name: 'Links 1' }).textContent).not.toContain('→')
    fireEvent.click(screen.getByRole('button', { name: 'Rechts A' })) // lösen
    expect((screen.getByRole('button', { name: /Abgeben/ }) as HTMLButtonElement).disabled).toBe(
      true,
    )
    expect(onSubmit).not.toHaveBeenCalled()
  })
})
