import { act, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CountUp, Loading, Menu, Modal, Segmented, Toast } from '.'

/** „Bewegung reduzieren“ aus (true) bzw. an (false) */
function motion(allowed: boolean) {
  window.matchMedia = vi.fn((query: string) => ({
    matches: query.includes('no-preference') ? allowed : !allowed,
  })) as never
}

beforeEach(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true
  }
})

afterEach(() => {
  vi.useRealTimers()
  // @ts-expect-error -- jsdom hat kein matchMedia
  delete window.matchMedia
})

describe('CountUp', () => {
  it('zählt hoch, bei neuem Wert ab dem alten weiter', () => {
    motion(true)
    vi.useFakeTimers()
    const { container, rerender } = render(<CountUp value={1000} from={0} ms={500} />)
    expect(container.textContent).toBe('0')
    act(() => vi.advanceTimersByTime(250))
    const half = Number(container.textContent?.replace('.', ''))
    expect(half).toBeGreaterThan(0)
    expect(half).toBeLessThan(1000)
    act(() => vi.advanceTimersByTime(400))
    expect(container.textContent).toBe('1.000')
    rerender(<CountUp value={1500} from={0} ms={500} />)
    expect(container.textContent).toBe('1.000')
    act(() => vi.advanceTimersByTime(600))
    expect(container.textContent).toBe('1.500')
  })

  it('zeigt bei „Bewegung reduzieren“ sofort den Endwert', () => {
    motion(false)
    const { container } = render(<CountUp value={820} from={0} />)
    expect(container.textContent).toBe('820')
  })
})

describe('Weiches Schließen', () => {
  function Demo() {
    const [open, setOpen] = useState(true)
    return (
      <div data-testid="host">
        {open && (
          <Modal title="Quiz löschen?" onClose={() => setOpen(false)}>
            Text
          </Modal>
        )}
      </div>
    )
  }

  it('Fenster blendet aus und ist dann weg', async () => {
    motion(true)
    vi.useFakeTimers()
    render(
      <StrictMode>
        <Demo />
      </StrictMode>,
    )
    // StrictMode: kein ausblendendes Element, solange das Fenster offen ist
    await act(async () => undefined)
    expect(document.querySelectorAll('.leaving')).toHaveLength(0)
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Schließen' })))
    const leaving = document.querySelector('.leaving')
    expect(leaving?.getAttribute('aria-hidden')).toBe('true')
    expect(screen.queryByRole('dialog')).toBeNull()
    act(() => vi.advanceTimersByTime(200))
    expect(screen.getByTestId('host').childElementCount).toBe(0)
  })

  it('ohne Bewegung sofort weg; Escape schließt', async () => {
    motion(false)
    render(<Demo />)
    const dialog = screen.getByRole('dialog', { hidden: true })
    await act(async () => void fireEvent(dialog, new Event('cancel', { cancelable: true })))
    expect(screen.getByTestId('host').childElementCount).toBe(0)
  })

  it('Menü: ausblendende Einträge sind nicht mehr erreichbar', async () => {
    motion(true)
    render(<Menu label="Mehr" items={[{ label: 'Export', onSelect: () => undefined }]} />)
    fireEvent.click(screen.getByRole('button', { name: 'Mehr' }))
    await act(async () => void fireEvent.click(screen.getByRole('menuitem', { name: 'Export' })))
    expect(screen.queryByRole('menuitem')).toBeNull()
    expect(screen.getByRole('button', { name: 'Mehr' }).getAttribute('aria-expanded')).toBe('false')
  })
})

describe('Modal', () => {
  function Demo() {
    const [open, setOpen] = useState(false)
    return (
      <>
        <button onClick={() => setOpen(true)}>Neues Quiz</button>
        {open && (
          <Modal title="Neues Quiz" onClose={() => setOpen(false)}>
            <button data-autofocus>Leer beginnen</button>
          </Modal>
        )}
      </>
    )
  }

  it.each([true, false])('gibt den Fokus an den Auslöser zurück (Bewegung: %s)', async (on) => {
    motion(on)
    render(<Demo />)
    const opener = screen.getByRole('button', { name: 'Neues Quiz' })
    opener.focus()
    fireEvent.click(opener)
    expect(document.activeElement?.textContent).toBe('Leer beginnen')
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Schließen' })))
    expect(document.activeElement).toBe(opener)
  })
})

describe('Toast', () => {
  it('zeigt nichts ohne Meldung', () => {
    const { rerender } = render(<Toast>{null}</Toast>)
    expect(screen.queryByRole('status')).toBeNull()
    rerender(<Toast>Gespeichert.</Toast>)
    expect(screen.getByRole('status').textContent).toBe('Gespeichert.')
  })
})

describe('Loading', () => {
  it('sagt Screenreadern, was geladen wird; folgt einer auf den anderen, blinkt nichts', () => {
    vi.useFakeTimers()
    const { rerender } = render(<Loading key={'a' as string} label="Lade Quizze …" shape="tiles" />)
    expect(screen.getByRole('status').textContent).toBe('Lade Quizze …')
    expect(screen.getByRole('status').style.animationDelay).toBe('180ms')
    vi.advanceTimersByTime(300)
    rerender(<Loading key="b" label="Lade Quiz …" shape="page" />)
    expect(screen.getByRole('status').style.animationDelay).toBe('0ms')
  })
})

describe('Segmented', () => {
  it('bleibt eine Radio-Gruppe mit Markierung', () => {
    const onChange = vi.fn()
    render(
      <Segmented
        label="Ansicht"
        value={'a' as 'a' | 'b'}
        options={[
          { value: 'a', label: 'Kacheln' },
          { value: 'b', label: 'Liste' },
        ]}
        onChange={onChange}
      />,
    )
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Kacheln' }).checked).toBe(true)
    fireEvent.click(screen.getByRole('radio', { name: 'Liste' }))
    expect(onChange).toHaveBeenCalledWith('b')
  })
})
