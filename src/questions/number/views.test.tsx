import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PublicQuestion, RevealInfo } from '../../core/types'
import { NumberHostView } from './HostView'
import { NumberPlayerView } from './PlayerView'
import { NumberRevealView } from './RevealView'
import type { NumberPublic } from './schema'

const data: NumberPublic = {
  fields: [
    { label: 'x₁', kind: 'number' },
    { label: 'x₂', kind: 'number' },
  ],
  unordered: true,
  allowNone: true,
}
const question = {
  index: 0,
  id: 'q',
  type: 'number',
  prompt: '',
  tags: [],
  timeLimit: 30,
  points: 1000,
  data,
} as PublicQuestion

function renderPlayer(onSubmit = vi.fn(), d: NumberPublic = data) {
  render(
    <NumberPlayerView
      question={question}
      data={d}
      showPrompt
      shuffleSeed={null}
      disabled={false}
      onSubmit={onSubmit}
    />,
  )
  return onSubmit
}

function mockCoarse(coarse: boolean) {
  window.matchMedia = vi.fn().mockReturnValue({ matches: coarse }) as never
}

afterEach(() => {
  // @ts-expect-error zurücksetzen
  delete window.matchMedia
})

describe('number-Ansichten', () => {
  it('liest Brüche und Komma und gibt ab', () => {
    const onSubmit = renderPlayer()
    const [a, b] = screen.getAllByRole('textbox')
    fireEvent.change(a, { target: { value: '1/2' } })
    fireEvent.change(b, { target: { value: '-0,5' } })
    expect(screen.getByText('= 0,5')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Abgeben' }))
    expect(onSubmit).toHaveBeenCalledWith({ values: [0.5, -0.5] })
  })

  it('sperrt „Abgeben“ bei unlesbarer Eingabe', () => {
    const onSubmit = renderPlayer()
    fireEvent.change(screen.getAllByRole('textbox')[0], { target: { value: '1,,2' } })
    expect(screen.getByText(/Nicht lesbar/)).toBeTruthy()
    const button = screen.getByRole('button', { name: 'Abgeben' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    fireEvent.click(button)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('bietet „Keine Lösung“ an', () => {
    const onSubmit = renderPlayer()
    fireEvent.click(screen.getByRole('button', { name: 'Keine Lösung' }))
    expect(onSubmit).toHaveBeenCalledWith({ none: true })
  })

  it('nutzt am Handy die eigene Tastatur', () => {
    mockCoarse(true)
    const onSubmit = renderPlayer(vi.fn(), {
      fields: [{ label: 'P', kind: 'point' }],
      unordered: false,
      allowNone: false,
    })
    const input = screen.getByRole('textbox') as HTMLInputElement
    expect(input.readOnly).toBe(true)
    for (const name of ['2', 'Trennstrich für Punkte', 'Minus', '1', '3', 'Löschen']) {
      fireEvent.click(screen.getByRole('button', { name }))
    }
    expect(input.value).toBe('2|-1')
    fireEvent.click(screen.getByRole('button', { name: 'Abgeben' }))
    expect(onSubmit).toHaveBeenCalledWith({ values: [[2, -1]] })
  })

  it('am Computer: Tippen und Bildschirm-Tastatur an der Cursorposition', async () => {
    mockCoarse(false)
    renderPlayer(vi.fn(), {
      fields: [{ label: 'x', kind: 'number' }],
      unordered: false,
      allowNone: false,
    })
    const input = screen.getByRole('textbox') as HTMLInputElement
    expect(input.readOnly).toBe(false)
    fireEvent.change(input, { target: { value: '12' } })
    input.focus()
    input.setSelectionRange(1, 1)
    fireEvent.click(screen.getByRole('button', { name: 'Komma' }))
    expect(input.value).toBe('1,2')
    await new Promise((r) => requestAnimationFrame(r))
    expect(input.selectionStart).toBe(2)
    fireEvent.click(screen.getByRole('button', { name: 'Löschen' }))
    expect(input.value).toBe('12')
  })

  it('Beamer zeigt die häufigsten Antworten ohne Lösung', () => {
    render(
      <NumberHostView
        question={question}
        data={data}
        distribution={{ counts: { '−2; 2': 5, '2; 4': 2, none: 1 }, total: 8 }}
      />,
    )
    expect(screen.getByText('−2; 2')).toBeTruthy()
    expect(screen.getByText('keine Lösung')).toBeTruthy()
    expect(screen.queryByText(/richtig/)).toBeNull()
  })

  it('Auflösung markiert richtige und teilweise richtige Antworten', () => {
    const reveal: RevealInfo = {
      index: 0,
      solution: { values: [-2, 2], tolerance: 0.01, unordered: true },
      distribution: { counts: { '−2; 2': 5, '2; 4': 2, '0; 1': 1 }, total: 8 },
      correctShare: 5 / 8,
    }
    render(
      <NumberRevealView
        question={question}
        data={data}
        reveal={reveal}
        myAnswer={{ values: [4, 2] }}
        compact
      />,
    )
    expect(screen.getByText('Lösung:')).toBeTruthy()
    expect(screen.getAllByText('✓ richtig')).toHaveLength(1)
    expect(screen.getAllByText('teilweise')).toHaveLength(1)
    expect(screen.getByText('deine Wahl')).toBeTruthy()
  })
})
