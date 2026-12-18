import { useState, type FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../app/auth/AuthContext'
import { NotTeacherNotice } from '../app/auth/NotTeacherNotice'
import { LegalLinks } from '../app/LegalLinks'
import page from '../app/Page.module.css'
import { AUTH_ERROR_KEY, AuthFailure, requestPasswordReset, signInTeacher } from '../lib/auth'
import { Button, Card, Input, ResultBadge } from '../ui'

type Mode = 'login' | 'reset' | 'reset-sent'

function takeRedirectError(): string | undefined {
  const text = sessionStorage.getItem(AUTH_ERROR_KEY) ?? undefined
  sessionStorage.removeItem(AUTH_ERROR_KEY)
  return text
}

/** Anmeldung der Lehrkraft mit E-Mail und Passwort. */
export function LoginPage() {
  const { configured, loading, signedIn, isTeacher } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const from = (location.state as { from?: string } | null)?.from ?? '/host'

  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | undefined>(takeRedirectError)

  if (isTeacher) {
    return <Navigate to={from} replace />
  }
  if (signedIn && !loading) {
    return <NotTeacherNotice />
  }

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(undefined)
    try {
      await action()
    } catch (e) {
      setError(e instanceof AuthFailure ? e.message : 'Das hat nicht geklappt.')
    } finally {
      setBusy(false)
    }
  }

  function onLogin(e: FormEvent) {
    e.preventDefault()
    if (!email.trim() || !password) {
      setError('Bitte E-Mail und Passwort eingeben.')
      return
    }
    void run(() => signInTeacher(email, password))
  }

  function onReset(e: FormEvent) {
    e.preventDefault()
    if (!email.trim()) {
      setError('Bitte die E-Mail-Adresse eingeben.')
      return
    }
    void run(async () => {
      await requestPasswordReset(email)
      setMode('reset-sent')
    })
  }

  if (!configured) {
    return (
      <div className={page.narrow}>
        <Card tone="red-soft">
          <h2>Anmeldung nicht verfügbar</h2>
          <p>Supabase ist in diesem Build nicht konfiguriert.</p>
        </Card>
      </div>
    )
  }

  return (
    <div className={page.narrow}>
      <h1>{mode === 'login' ? 'Anmelden' : 'Passwort vergessen'}</h1>

      {mode === 'reset-sent' ? (
        <Card pop className={page.stack}>
          <ResultBadge kind="correct" label="E-Mail verschickt" />
          <p>
            Falls ein Konto zu <strong>{email.trim()}</strong> existiert, kommt gleich eine E-Mail
            mit einem Link zum Zurücksetzen des Passworts.
          </p>
          <Button tone="paper" onClick={() => setMode('login')}>
            Zurück zur Anmeldung
          </Button>
        </Card>
      ) : (
        <Card pop>
          <form
            className={page.stack}
            onSubmit={mode === 'login' ? onLogin : onReset}
            noValidate
            aria-label={mode === 'login' ? 'Anmelden' : 'Passwort zurücksetzen'}
          >
            <Input
              label="E-Mail"
              type="email"
              autoComplete="username"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            {mode === 'login' && (
              <Input
                label="Passwort"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            )}
            {error && <ResultBadge kind="wrong" label={error} />}
            <Button type="submit" size="lg" block disabled={busy}>
              {busy ? 'Bitte warten …' : mode === 'login' ? 'Anmelden' : 'Link anfordern'}
            </Button>
          </form>
        </Card>
      )}

      {mode === 'login' && (
        <Button
          tone="paper"
          size="sm"
          className={page.start}
          onClick={() => {
            setMode('reset')
            setError(undefined)
          }}
        >
          Passwort vergessen?
        </Button>
      )}
      {mode === 'reset' && (
        <Button tone="paper" size="sm" className={page.start} onClick={() => setMode('login')}>
          Zurück zur Anmeldung
        </Button>
      )}
      {mode === 'login' && (
        <Card tone="yellow-soft" className={page.stack}>
          <h2>Noch kein Konto?</h2>
          <p>Lehrkräfte registrieren sich mit E-Mail, Passwort und einem Einladungscode.</p>
          <Button
            tone="paper"
            className={page.start}
            onClick={() => navigate('/login/registrieren')}
          >
            Registrieren
          </Button>
        </Card>
      )}
      <p className={page.muted}>Nur für Lehrkräfte. SuS treten mit der PIN bei.</p>
      <LegalLinks />
    </div>
  )
}
