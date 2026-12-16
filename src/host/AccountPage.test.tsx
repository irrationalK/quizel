import { fireEvent, render, screen } from '@testing-library/react'
import type { Session } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthState } from '../app/auth/AuthContext'
import { AUTH_NOTICE_KEY } from '../lib/auth'
import { AccountPage } from './AccountPage'

const auth = vi.hoisted(() => ({ changeEmail: vi.fn() }))

vi.mock('../lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/auth')>()),
  changeEmail: auth.changeEmail,
}))

function renderPage(user: { email: string; new_email?: string }) {
  const value: AuthState = {
    configured: true,
    loading: false,
    session: { user: { ...user, is_anonymous: false } } as unknown as Session,
    signedIn: true,
    isTeacher: true,
  }
  return render(
    <AuthContext.Provider value={value}>
      <AccountPage />
    </AuthContext.Provider>,
  )
}

function submit(email: string) {
  fireEvent.change(screen.getByLabelText('Neue E-Mail-Adresse'), { target: { value: email } })
  fireEvent.click(screen.getByRole('button', { name: 'E-Mail-Adresse ändern' }))
}

beforeEach(() => auth.changeEmail.mockResolvedValue(undefined))
afterEach(() => {
  vi.clearAllMocks()
  sessionStorage.clear()
})

describe('Mein Konto', () => {
  it('zeigt die aktuelle Adresse', () => {
    renderPage({ email: 'alt@example.org' })
    expect(screen.getByText('alt@example.org')).toBeTruthy()
  })

  it('prüft die neue Adresse', () => {
    renderPage({ email: 'alt@example.org' })
    submit('kein-at')
    expect(screen.getByText('Bitte eine gültige E-Mail-Adresse eingeben.')).toBeTruthy()
    submit('ALT@example.org')
    expect(screen.getByText('Das ist schon deine aktuelle E-Mail-Adresse.')).toBeTruthy()
    expect(auth.changeEmail).not.toHaveBeenCalled()
  })

  it('fordert den Wechsel an und erklärt die Bestätigung', async () => {
    renderPage({ email: 'alt@example.org' })
    submit(' neu@example.org ')
    expect(await screen.findByText(/wartet auf Bestätigung/)).toBeTruthy()
    expect(screen.getByText('neu@example.org')).toBeTruthy()
    expect(auth.changeEmail).toHaveBeenCalledWith('neu@example.org')
  })

  it('zeigt einen noch offenen Wechsel', () => {
    renderPage({ email: 'alt@example.org', new_email: 'neu@example.org' })
    expect(screen.getByText(/wartet auf Bestätigung/)).toBeTruthy()
  })

  it('meldet den abgeschlossenen Wechsel nach dem Link', () => {
    sessionStorage.setItem(AUTH_NOTICE_KEY, 'email-changed')
    renderPage({ email: 'neu@example.org' })
    expect(screen.getByText('Deine E-Mail-Adresse wurde geändert.')).toBeTruthy()
  })
})
