import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { Menu } from './Menu'

function setup() {
  const a = vi.fn()
  const b = vi.fn()
  render(
    <>
      <Menu
        label="Mehr"
        items={[
          { label: 'Erstes', onSelect: a },
          { label: 'Gesperrt', onSelect: vi.fn(), disabled: true },
          { label: 'Löschen', onSelect: b, tone: 'danger', separated: true },
        ]}
      />
      <button type="button">Außen</button>
    </>,
  )
  return { a, b, trigger: screen.getByRole('button', { name: 'Mehr' }) }
}

describe('Menu', () => {
  it('öffnet, fokussiert den ersten Eintrag und führt die Wahl aus', () => {
    const { a, trigger } = setup()
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    fireEvent.click(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Erstes' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Erstes' }))
    expect(a).toHaveBeenCalledOnce()
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('Pfeiltasten überspringen gesperrte Einträge, Escape schließt', () => {
    setup()
    const trigger = screen.getByRole('button', { name: 'Mehr' })
    fireEvent.keyDown(trigger, { key: 'ArrowDown' })
    const menu = screen.getByRole('menu')
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Löschen' }))
    fireEvent.keyDown(menu, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Erstes' }))
    fireEvent.keyDown(menu, { key: 'Escape' })
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('Klick daneben schließt', () => {
    setup()
    fireEvent.click(screen.getByRole('button', { name: 'Mehr' }))
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Außen' }))
    expect(screen.queryByRole('menu')).toBeNull()
  })
})
