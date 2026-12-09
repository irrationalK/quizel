import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { PublicQuestion } from '../../core/types'
import { SliderPlayerView } from './PlayerView'
import type { SliderPublic } from './schema'

const data: SliderPublic = { min: 0, max: 2, step: 0.5 }
const question = {
  index: 0,
  id: 's',
  type: 'slider',
  prompt: '',
  tags: [],
  data,
} as never as PublicQuestion

describe('slider-Ansicht', () => {
  it('startet in der Mitte, −/+ und Regler, Abgeben sendet den Wert', () => {
    const onSubmit = vi.fn()
    render(
      <SliderPlayerView
        question={question}
        data={data}
        showPrompt
        shuffleSeed={null}
        disabled={false}
        onSubmit={onSubmit}
      />,
    )
    const range = screen.getByRole('slider', { name: 'Wert' }) as HTMLInputElement
    expect(range.value).toBe('1')
    fireEvent.click(screen.getByRole('button', { name: 'größer' }))
    fireEvent.click(screen.getByRole('button', { name: 'größer' }))
    expect((screen.getByRole('button', { name: 'größer' }) as HTMLButtonElement).disabled).toBe(
      true,
    )
    fireEvent.change(range, { target: { value: '0.5' } })
    fireEvent.click(screen.getByRole('button', { name: 'kleiner' }))
    expect(range.value).toBe('0')
    fireEvent.click(screen.getByRole('button', { name: 'Abgeben' }))
    expect(onSubmit).toHaveBeenCalledWith({ value: 0 })
  })
})
