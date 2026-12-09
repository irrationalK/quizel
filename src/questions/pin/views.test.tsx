import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { PublicQuestion, RevealInfo } from '../../core/types'
import { PinHostView } from './HostView'
import { PinPlayerView } from './PlayerView'
import { PinRevealView } from './RevealView'
import type { PinPublic } from './schema'

vi.mock('jsxgraph', () => ({
  default: {
    JSXGraph: {
      initBoard: () => ({ create: () => ({}), resizeContainer: () => {}, update: () => {} }),
      freeBoard: () => {},
    },
  },
}))

// Bild-Brett: x, y relativ (0..1) – einfache Umrechnung im Test
const data: PinPublic = {
  board: { kind: 'image', src: 'examples/bild.png', alt: 'Skizze' },
  maxPins: 2,
  targetCount: null,
}
const question = {
  index: 0,
  id: 'q',
  type: 'pin',
  prompt: '',
  tags: [],
  timeLimit: 30,
  points: 1000,
  data,
} as PublicQuestion

function setup() {
  const onSubmit = vi.fn()
  render(
    <PinPlayerView
      question={question}
      data={data}
      showPrompt
      shuffleSeed={null}
      disabled={false}
      onSubmit={onSubmit}
    />,
  )
  const layer = screen.getByRole('application')
  layer.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100 }) as DOMRect
  const tap = (x: number, y: number, id = 1) => {
    fireEvent.pointerDown(layer, { clientX: x, clientY: y, pointerId: id })
    fireEvent.pointerUp(layer, { clientX: x, clientY: y, pointerId: id })
  }
  return { onSubmit, layer, tap }
}

describe('pin-Ansichten', () => {
  it('setzt Pins per Tippen und gibt sie ab', () => {
    const { onSubmit, tap } = setup()
    tap(50, 50)
    tap(150, 25)
    expect(screen.getAllByTestId('pin')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Abgeben' }))
    expect(onSubmit).toHaveBeenCalledWith({
      pins: [
        { x: 0.25, y: 0.5 },
        { x: 0.75, y: 0.25 },
      ],
    })
  })

  it('entfernt einen Pin beim erneuten Tippen und begrenzt die Anzahl', () => {
    const { tap } = setup()
    tap(50, 50)
    tap(150, 50)
    tap(100, 90)
    expect(screen.getAllByTestId('pin')).toHaveLength(2)
    expect(screen.getByRole('status').textContent).toMatch(/Höchstens 2 Punkte/)
    tap(52, 51)
    expect(screen.getAllByTestId('pin')).toHaveLength(1)
  })

  it('verschiebt einen Pin per Ziehen', () => {
    const { onSubmit, layer, tap } = setup()
    tap(50, 50)
    fireEvent.pointerDown(layer, { clientX: 50, clientY: 50, pointerId: 2 })
    fireEvent.pointerMove(layer, { clientX: 120, clientY: 80, pointerId: 2 })
    fireEvent.pointerUp(layer, { clientX: 120, clientY: 80, pointerId: 2 })
    expect(screen.getAllByTestId('pin')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Abgeben' }))
    expect(onSubmit).toHaveBeenCalledWith({ pins: [{ x: 0.6, y: 0.8 }] })
  })

  it('versetzt bei nur einem erlaubten Punkt den Pin', () => {
    const onSubmit = vi.fn()
    render(
      <PinPlayerView
        question={question}
        data={{ ...data, maxPins: 1 }}
        showPrompt
        shuffleSeed={null}
        disabled={false}
        onSubmit={onSubmit}
      />,
    )
    const layer = screen.getByRole('application')
    layer.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100 }) as DOMRect
    for (const [x, y] of [
      [50, 50],
      [150, 50],
    ]) {
      fireEvent.pointerDown(layer, { clientX: x, clientY: y, pointerId: 1 })
      fireEvent.pointerUp(layer, { clientX: x, clientY: y, pointerId: 1 })
    }
    expect(screen.getAllByTestId('pin')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: 'Abgeben' }))
    expect(onSubmit).toHaveBeenCalledWith({ pins: [{ x: 0.75, y: 0.5 }] })
  })

  it('Beamer zeigt vor der Auflösung keine Ziele', () => {
    const { container } = render(
      <PinHostView
        question={question}
        data={data}
        distribution={{ counts: { '25:25': 3, '10:40': 1 }, total: 4 }}
      />,
    )
    expect(container.querySelectorAll('ellipse')).toHaveLength(0)
    expect(container.querySelectorAll('[title]')).toHaveLength(2)
  })

  it('Auflösung zeigt Ziele und markiert eigene Pins', () => {
    const reveal: RevealInfo = {
      index: 0,
      solution: [{ x: 0.5, y: 0.5, dx: 0.1, dy: 0.1 }],
      distribution: { counts: { '25:25': 3 }, total: 3 },
      correctShare: 1,
    }
    const { container } = render(
      <PinRevealView
        question={question}
        data={data}
        reveal={reveal}
        myAnswer={{
          pins: [
            { x: 0.52, y: 0.5 },
            { x: 0.1, y: 0.1 },
          ],
        }}
        compact
      />,
    )
    expect(container.querySelectorAll('ellipse')).toHaveLength(1)
    expect(screen.getByLabelText('Treffer')).toBeTruthy()
    expect(screen.getByLabelText('daneben')).toBeTruthy()
    expect(screen.getByText('1 von 1 Zielen getroffen')).toBeTruthy()
  })
})
