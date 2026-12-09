import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ANSWER_STYLES, AnswerTile, Button, FitTitle, Input, ResultBadge, Sticker } from '.'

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

  it('unterscheidet die Optionen per Buchstabe, alle im selben Gelb', () => {
    expect(ANSWER_STYLES.map((a) => a.letter).join('')).toBe('ABCDEF')
    // einheitlich gelb – nie Grün/Rot der Rückmeldung
    for (const a of ANSWER_STYLES) expect(a.tone).toBe('yellow')
  })
})

describe('ResultBadge', () => {
  it('kombiniert Symbol und Text', () => {
    const { container } = render(<ResultBadge kind="wrong" />)
    expect(screen.getByText('Falsch')).toBeTruthy()
    expect(container.querySelector('svg path')).toBeTruthy()
  })
})

describe('FitTitle', () => {
  it('rendert eine Überschrift mit dem Text', () => {
    render(<FitTitle>Darstellungswechsel – Term, Graph, Parameter</FitTitle>)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(
      'Darstellungswechsel – Term, Graph, Parameter',
    )
  })
})
