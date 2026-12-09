import { fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import type { Question } from '../core/quizSchema'
import { getModule } from './registry'

/** Formular eines Typs mit eigenem Zustand; `current()` liefert den letzten Stand */
function setup(type: Parameters<typeof getModule>[0]) {
  const mod = getModule(type)!
  let latest = mod.template('q1') as Question
  function Harness() {
    const [q, setQ] = useState(latest)
    const Form = mod.EditorForm!
    return (
      <Form
        question={q as never}
        onChange={(next: Question) => {
          latest = next
          setQ(next)
        }}
      />
    )
  }
  render(<Harness />)
  return {
    current: () => latest as Record<string, unknown> & Question,
    valid: () => mod.schema.safeParse(latest).success,
  }
}

describe('Editor-Formulare', () => {
  it('jeder Typ hat ein Formular', async () => {
    const { QUESTION_MODULES } = await import('./registry')
    const modules = Object.entries(QUESTION_MODULES)
    expect(modules).toHaveLength(11)
    for (const [t, m] of modules) expect(m?.EditorForm, t).toBeTruthy()
  })

  it('Reihenfolge: Elemente bearbeiten, hinzufügen, verschieben', () => {
    const f = setup('order')
    fireEvent.change(screen.getByLabelText('Schritt 1'), { target: { value: 'Ausklammern' } })
    fireEvent.click(screen.getByRole('button', { name: '+ Element' }))
    fireEvent.change(screen.getByLabelText('Schritt 4'), { target: { value: 'Lösen' } })
    fireEvent.click(screen.getByRole('button', { name: 'Schritt 1 nach unten' }))
    const items = f.current().items as { id: string; text: string }[]
    expect(items.map((i) => i.text)).toEqual(['Schritt 2', 'Ausklammern', 'Schritt 3', 'Lösen'])
    expect(new Set(items.map((i) => i.id)).size).toBe(4)
    expect(f.valid()).toBe(true)
  })

  it('Fehler finden: Fehlerzeile wandert beim Verschieben und Löschen mit', () => {
    const f = setup('finderror')
    expect(f.current().errorLine).toBe(1)
    fireEvent.click(screen.getByRole('button', { name: 'Zeile 2 nach oben' }))
    expect(f.current().errorLine).toBe(0)
    fireEvent.click(screen.getByLabelText(/Zeile 3 ist die fehlerhafte Zeile/))
    expect(f.current().errorLine).toBe(2)
    fireEvent.click(screen.getByRole('button', { name: 'Zeile 1 entfernen' }))
    expect(f.current().errorLine).toBe(1)
    expect(f.valid()).toBe(true)
  })

  it('Zahleneingabe: Punkt als Lösung, „keine Lösung“', () => {
    const f = setup('number')
    fireEvent.click(screen.getByLabelText('Punkt'))
    fireEvent.change(screen.getByLabelText('Lösung x'), { target: { value: '(2|−1,5)' } })
    expect(f.current().solution).toEqual([[2, -1.5]])
    expect(f.valid()).toBe(true)
    fireEvent.change(screen.getByLabelText('Lösung x'), { target: { value: '(2|' } })
    expect(screen.getByText(/Kein gültiger Punkt/)).toBeTruthy()
    expect(f.current().solution).toEqual([[2, -1.5]])

    fireEvent.click(screen.getByLabelText(/Knopf „keine Lösung“/))
    fireEvent.click(screen.getByLabelText('„keine Lösung“'))
    expect(f.current().solution).toEqual([])
    expect(screen.queryByLabelText('Lösung x')).toBeNull()
    expect(f.valid()).toBe(true)

    fireEvent.click(screen.getByLabelText('die eingetragenen Werte'))
    fireEvent.click(screen.getByRole('button', { name: '+ Eingabefeld' }))
    expect(f.current().solution).toEqual([[0, 0], 0])
    expect(f.valid()).toBe(true)
  })

  it('Zuordnen: Inhalt als Graph', () => {
    const f = setup('match')
    fireEvent.change(screen.getByLabelText('Rechts 2'), { target: { value: '' } })
    const pair2 = screen.getByText('Paar 2').closest('li')!
    fireEvent.click(within(pair2).getAllByLabelText('mit Graph')[1])
    const pairs = f.current().pairs as { right: { text?: string; graph?: unknown } }[]
    expect(pairs[1].right.text).toBeUndefined()
    expect(pairs[1].right.graph).toBeTruthy()
    expect(f.valid()).toBe(true)
  })

  it('Kategorien: Element umsortieren, Kategorie löschen', () => {
    const f = setup('categorize')
    fireEvent.change(screen.getByRole('textbox', { name: 'Kategorie 2' }), {
      target: { value: 'gerade' },
    })
    const item1 = screen.getByText('Element 1').closest('li')!
    fireEvent.click(within(item1).getByLabelText('gerade'))
    const items = () => f.current().items as { category: string }[]
    expect(items()[0].category).toBe('k2')
    fireEvent.click(screen.getByRole('button', { name: '+ Kategorie' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Kategorie 3' }), {
      target: { value: 'keine' },
    })
    fireEvent.click(within(item1).getByLabelText('keine'))
    fireEvent.click(screen.getByRole('button', { name: 'Kategorie 3 entfernen' }))
    expect(items()[0].category).toBe('k1')
    expect(f.valid()).toBe(true)
  })

  it('Schieberegler: Werte und Live-Graph', () => {
    const f = setup('slider')
    fireEvent.change(screen.getByLabelText('richtiger Wert'), { target: { value: '2,5' } })
    fireEvent.change(screen.getByLabelText('Schrittweite'), { target: { value: '1/2' } })
    expect(f.current()).toMatchObject({ solution: 2.5, step: 0.5 })
    fireEvent.click(screen.getByLabelText(/Live-Graph am Handy/))
    fireEvent.change(screen.getByLabelText('Term 1'), { target: { value: 'a*x^3 - 2*x' } })
    expect(f.valid()).toBe(true)
    fireEvent.change(screen.getByLabelText('Parameter'), { target: { value: 'b' } })
    expect(screen.getByText(/kein gültiger Term|unbekannt/i)).toBeTruthy()
    expect(f.valid()).toBe(false)
  })

  it('Anpinnen: Ziele bearbeiten, maxPins folgt, Wechsel zu Bild', () => {
    const f = setup('pin')
    fireEvent.change(screen.getByLabelText('Toleranz x (±)'), { target: { value: '0,5' } })
    expect((f.current().targets as { dx: number }[])[0].dx).toBe(0.5)
    fireEvent.click(screen.getByLabelText('Bild'))
    const t = (f.current().targets as { x: number; y: number }[])[0]
    // (0|−2) im Ausschnitt [−5,5]×[−5,5] → Mitte, 70 % von oben
    expect(t).toMatchObject({ x: 0.5, y: 0.7 })
    expect(screen.getByText('Erst eine Bildadresse eintragen.')).toBeTruthy()
    expect(f.valid()).toBe(false)
  })
})
