import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthState } from '../app/auth/AuthContext'
import { LoginPage } from './LoginPage'
import { RegisterPage } from './RegisterPage'

const auth = vi.hoisted(() => ({
  checkInviteCode: vi.fn(),
  signUpTeacher: vi.fn(),
}))

vi.mock('../lib/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/auth')>()),
  checkInviteCode: auth.checkInviteCode,
  signUpTeacher: auth.signUpTeacher,
}))

function renderAt(path: string, state: Partial<AuthState> = {}) {
  const value: AuthState = {
    configured: true,
    loading: false,
    session: null,
    signedIn: false,
    isTeacher: false,
    ...state,
  }
  return render(
    <AuthContext.Provider value={value}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/login/registrieren" element={<RegisterPage />} />
          <Route path="/host" element={<p>Bibliothek</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

function fill(values: Record<string, string>) {
  for (const [label, value] of Object.entries(values)) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } })
  }
}

const valid = {
  'E-Mail': 'neu@example.org',
  Passwort: 'geheim123',
  'Passwort wiederholen': 'geheim123',
  Einladungscode: 'Mathe-Kollegium-7Q4K',
}

beforeEach(() => {
  auth.checkInviteCode.mockResolvedValue(true)
  auth.signUpTeacher.mockResolvedValue('confirm')
})
afterEach(() => vi.clearAllMocks())

describe('Registrieren', () => {
  it('führt vom Login zur Registrierung', () => {
    renderAt('/login')
    fireEvent.click(screen.getByRole('button', { name: 'Registrieren' }))
    expect(screen.getByRole('heading', { name: 'Registrieren' })).toBeTruthy()
  })

  it('prüft die Eingaben, bevor etwas verschickt wird', () => {
    renderAt('/login/registrieren')
    fill({ ...valid, 'Passwort wiederholen': 'anders123' })
    fireEvent.click(screen.getByRole('button', { name: 'Konto erstellen' }))
    expect(screen.getByText('Die beiden Passwörter stimmen nicht überein.')).toBeTruthy()
    fill({ ...valid, Passwort: 'kurz', 'Passwort wiederholen': 'kurz' })
    fireEvent.click(screen.getByRole('button', { name: 'Konto erstellen' }))
    expect(screen.getByText('Das Passwort braucht mindestens 8 Zeichen.')).toBeTruthy()
    fill({ ...valid, Einladungscode: ' ' })
    fireEvent.click(screen.getByRole('button', { name: 'Konto erstellen' }))
    expect(screen.getByText('Bitte den Einladungscode eingeben.')).toBeTruthy()
    expect(auth.signUpTeacher).not.toHaveBeenCalled()
  })

  it('lehnt einen ungültigen Einladungscode ab', async () => {
    auth.checkInviteCode.mockResolvedValue(false)
    renderAt('/login/registrieren')
    fill(valid)
    fireEvent.click(screen.getByRole('button', { name: 'Konto erstellen' }))
    expect(await screen.findByText('Der Einladungscode ist ungültig oder abgelaufen.')).toBeTruthy()
    expect(auth.signUpTeacher).not.toHaveBeenCalled()
  })

  it('legt das Konto an und bittet um Bestätigung der E-Mail', async () => {
    renderAt('/login/registrieren')
    fill(valid)
    fireEvent.click(screen.getByRole('button', { name: 'Konto erstellen' }))
    expect(await screen.findByText('Fast geschafft')).toBeTruthy()
    expect(screen.getByText('neu@example.org')).toBeTruthy()
    await waitFor(() =>
      expect(auth.signUpTeacher).toHaveBeenCalledWith(
        'neu@example.org',
        'geheim123',
        'Mathe-Kollegium-7Q4K',
      ),
    )
  })

  it('leitet freigeschaltete Lehrkräfte zur Bibliothek', () => {
    renderAt('/login/registrieren', { signedIn: true, isTeacher: true })
    expect(screen.getByText('Bibliothek')).toBeTruthy()
  })
})
