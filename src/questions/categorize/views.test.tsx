import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { PublicQuestion } from '../../core/types'
import { CategorizePlayerView } from './PlayerView'
import type { CategorizePublic } from './schema'

const data: CategorizePublic = {
  categories: [
    { id: 'g', label: 'gerade' },
    { id: 'u', label: 'ungerade' },
  ],
  items: [
    { id: 'a', content: { text: '2' } },
    { id: 'b', content: { text: '3' } },
    { id: 'c', content: { text: '4' } },
  ],
}
const question = {
  index: 0,
  id: 'c',
  type: 'categorize',
  prompt: '',
  tags: [],
  data,
} as never as PublicQuestion

describe('categorize-Ansicht', () => {
  it('Element antippen, Kategorie antippen, zurücklegen, abgeben', () => {
    const onSubmit = vi.fn()
    render(
      <CategorizePlayerView
        question={question}
        data={data}
        showPrompt
        shuffleSeed={null}
        disabled={false}
        onSubmit={onSubmit}
      />,
    )
    const gerade = () => screen.getByRole('button', { name: /^gerade/ })
    expect((gerade() as HTMLButtonElement).disabled).toBe(true) // erst Element wählen
    fireEvent.click(screen.getByRole('button', { name: '2' }))
    fireEvent.click(gerade())
    fireEvent.click(screen.getByRole('button', { name: '3' }))
    fireEvent.click(gerade()) // falsch einsortiert …
    fireEvent.click(screen.getByRole('button', { name: '3' }))
    fireEvent.click(screen.getByRole('button', { name: 'Zurücklegen' })) // … zurück
    fireEvent.click(screen.getByRole('button', { name: '3' }))
    fireEvent.click(screen.getByRole('button', { name: /^ungerade/ }))
    fireEvent.click(screen.getByRole('button', { name: /Abgeben \(2\/3\)/ }))
    expect(onSubmit).toHaveBeenCalledWith({ assignment: { a: 'g', b: 'u' } })
  })
})
