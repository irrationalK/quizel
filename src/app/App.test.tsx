import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { afterEach, describe, expect, it } from 'vitest'
import { App, AppRoutes } from './App'
import { AuthContext, type AuthState } from './auth/AuthContext'

afterEach(() => {
  window.location.hash = ''
})

function renderAt(path: string, auth: Partial<AuthState>) {
  const value: AuthState = {
    configured: true,
    loading: false,
    session: null,
    signedIn: false,
    isTeacher: false,
    ...auth,
  }
  return render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

const teacherSession = { user: { email: 'l@example.org', is_anonymous: false } } as Session

describe('Routing', () => {
  it('zeigt auf der Startseite die PIN-Eingabe', () => {
    window.location.hash = '#/'
    render(<App />)
    expect(screen.getByLabelText('Spiel-PIN')).toBeTruthy()
  })

  it('zeigt eine Fehlerseite für unbekannte Routen', () => {
    window.location.hash = '#/gibt-es-nicht'
    render(<App />)
    expect(screen.getByText('Seite nicht gefunden')).toBeTruthy()
  })
})

describe('Style-Guide', () => {
  it.each<[string, Partial<AuthState>]>([
    ['ohne Anmeldung', {}],
    ['ohne Supabase-Konfiguration', { configured: false }],
    ['anonymen SuS', { session: { user: { is_anonymous: true } } as Session }],
    ['nicht freigeschalteten Konten', { session: teacherSession, signedIn: true }],
  ])('erscheint %s, aber ohne den Abschnitt „Verbindung“', async (_who, auth) => {
    renderAt('/styleguide', auth)
    const headings = await screen.findAllByRole('heading', { level: 1 })
    expect(headings[0].textContent).toBe('Styleguide')
    expect(screen.getByRole('heading', { name: 'Farben' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Verbindung' })).toBeNull()
  })

  it('zeigt der Lehrkraft zusätzlich den Abschnitt „Verbindung“', async () => {
    renderAt('/styleguide', { session: teacherSession, signedIn: true, isTeacher: true })
    expect(await screen.findByRole('heading', { name: 'Verbindung' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Serverzeit' })).toBeTruthy()
  })
})

describe('Geschützte Seiten', () => {
  it('leitet ohne Anmeldung zum Login um', () => {
    renderAt('/host', {})
    expect(screen.getByRole('heading', { name: 'Anmelden' })).toBeTruthy()
  })

  it('leitet anonyme SuS zum Login um', () => {
    renderAt('/host', {
      session: { user: { is_anonymous: true } } as Session,
      isTeacher: false,
    })
    expect(screen.getByRole('heading', { name: 'Anmelden' })).toBeTruthy()
  })

  it('zeigt der Lehrkraft die Bibliothek und den Abmelde-Button', async () => {
    renderAt('/host', { session: teacherSession, signedIn: true, isTeacher: true })
    expect(await screen.findByText('Quiz-Bibliothek')).toBeTruthy()
    const nav = screen.getByRole('navigation', { name: 'Hauptbereiche' })
    expect(within(nav).getByRole('link', { name: 'Bibliothek' }).getAttribute('aria-current')).toBe(
      'page',
    )
    expect(within(nav).getByRole('link', { name: 'Auswertungen' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Konto' }))
    expect(screen.getByText('l@example.org')).toBeTruthy()
    expect(screen.getByRole('menuitem', { name: 'Abmelden' })).toBeTruthy()
  })

  it('schickt angemeldete Lehrkräfte vom Login zur Bibliothek', async () => {
    renderAt('/login', { session: teacherSession, signedIn: true, isTeacher: true })
    expect(await screen.findByText('Quiz-Bibliothek')).toBeTruthy()
  })

  it('weist nicht freigeschaltete Konten freundlich ab', () => {
    renderAt('/host', { session: teacherSession, signedIn: true, isTeacher: false })
    expect(screen.getByText('Nicht freigeschaltet')).toBeTruthy()
    expect(screen.queryByText('Quiz-Bibliothek')).toBeNull()
  })

  it('zeigt auch auf der Login-Seite den Hinweis für nicht freigeschaltete Konten', () => {
    renderAt('/login', { session: teacherSession, signedIn: true, isTeacher: false })
    expect(screen.getByText('Nicht freigeschaltet')).toBeTruthy()
  })

  it('meldet fehlende Konfiguration', () => {
    renderAt('/host', { configured: false })
    expect(screen.getByText('Anmeldung nicht verfügbar')).toBeTruthy()
  })
})
