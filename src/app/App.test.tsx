import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { App } from './App'

afterEach(() => {
  window.location.hash = ''
})

describe('Routing', () => {
  it('zeigt auf der Startseite die PIN-Eingabe', () => {
    window.location.hash = '#/'
    render(<App />)
    expect(screen.getByLabelText('Spiel-PIN')).toBeTruthy()
  })

  it('zeigt den Style-Guide unter #/styleguide', () => {
    window.location.hash = '#/styleguide'
    render(<App />)
    expect(screen.getAllByRole('heading', { level: 1 })[0].textContent).toBe('Styleguide')
    expect(screen.getByText('nicht konfiguriert')).toBeTruthy()
  })

  it('zeigt eine Fehlerseite für unbekannte Routen', () => {
    window.location.hash = '#/gibt-es-nicht'
    render(<App />)
    expect(screen.getByText('Seite nicht gefunden')).toBeTruthy()
  })
})
