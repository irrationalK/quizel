import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ANSWER_STYLES, AnswerTile, Button, Input, ResultBadge, Sticker } from '.'

describe('Button', () => {
  it('ist standardmäßig type="button" und klickbar', () => {
    const onClick = vi.fn()
    render(<Button onClick={onClick}>Weiter</Button>)
    const btn = screen.getByRole('button', { name: 'Weiter' })
    expect(btn).toHaveProperty('type', 'button')
    fireEvent.click(btn)
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('setzt die Füllfarbe über --tone', () => {
    render(<Button tone="green">OK</Button>)
    expect(screen.getByRole('button').style.getPropertyValue('--tone')).toBe('var(--green)')
  })
})

describe('Input', () => {
  it('verknüpft Label, Hinweis und Fehler', () => {
    render(<Input label="Spitzname" hint="2–20 Zeichen" error="Zu kurz" />)
    const input = screen.getByLabelText('Spitzname')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    const describedBy = input.getAttribute('aria-describedby') ?? ''
    expect(describedBy.split(' ')).toHaveLength(2)
    expect(screen.getByRole('alert').textContent).toContain('Zu kurz')
  })
})

describe('Sticker', () => {
  it('begrenzt die Drehung auf ±3°', () => {
    render(<Sticker rotate={10}>Hallo</Sticker>)
    expect(screen.getByText('Hallo').style.getPropertyValue('--rotate')).toBe('3deg')
  })
})

describe('AnswerTile', () => {
  it('zeigt den Buchstaben (nicht nur Farbe)', () => {
    render(<AnswerTile index={1}>Antwort</AnswerTile>)
    expect(screen.getByRole('button').textContent).toBe('BAntwort')
  })

  it('meldet die Auswahl über aria-pressed', () => {
    render(
      <AnswerTile index={0} selected>
        X
      </AnswerTile>,
    )
    expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('true')
  })

  it('hat für alle sechs Optionen verschiedene Farben und Buchstaben', () => {
    expect(new Set(ANSWER_STYLES.map((a) => a.tone)).size).toBe(6)
    expect(ANSWER_STYLES.map((a) => a.letter).join('')).toBe('ABCDEF')
    // eigene Palette: nie dieselben Farben wie Rückmeldung oder Buttons
    for (const a of ANSWER_STYLES) expect(a.tone).toMatch(/^answer-[a-f]$/)
  })
})

describe('ResultBadge', () => {
  it('kombiniert Symbol und Text', () => {
    const { container } = render(<ResultBadge kind="wrong" />)
    expect(screen.getByText('Falsch')).toBeTruthy()
    expect(container.querySelector('svg path')).toBeTruthy()
  })
})
