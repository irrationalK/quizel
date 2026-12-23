import { useState, type FormEvent } from 'react'
import { useAuth } from '../app/auth/AuthContext'
import page from '../app/Page.module.css'
import { AUTH_NOTICE_KEY, AuthFailure, changeEmail, changePassword } from '../lib/auth'
import { Button, Card, Input, ResultBadge } from '../ui'
import { ImageStorage } from './library/ImageStorage'

const MIN_LENGTH = 8
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const NOTICES: Record<string, string> = {
  'email-changed': 'Deine E-Mail-Adresse wurde geändert.',
  'email-change-partial':
    'Link bestätigt. Bitte öffne jetzt auch den Link in der E-Mail an die andere Adresse.',
}

function takeNotice(): string | undefined {
  const key = sessionStorage.getItem(AUTH_NOTICE_KEY)
  sessionStorage.removeItem(AUTH_NOTICE_KEY)
  return key ? NOTICES[key] : undefined
}

/** Konto der Lehrkraft (#/host/konto): E-Mail-Adresse, Passwort, Speicher für Bilder. */
export function AccountPage() {
  const { session } = useAuth()
  const current = session?.user.email ?? ''
  const pending = session?.user.new_email
  const [notice] = useState(takeNotice)
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [sentTo, setSentTo] = useState<string>()

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const next = email.trim()
    if (!EMAIL.test(next)) {
      setError('Bitte eine gültige E-Mail-Adresse eingeben.')
      return
    }
    if (next.toLowerCase() === current.toLowerCase()) {
      setError('Das ist schon deine aktuelle E-Mail-Adresse.')
      return
    }
    setBusy(true)
    setError(undefined)
    try {
      await changeEmail(next)
      setSentTo(next)
      setEmail('')
    } catch (err) {
      setError(err instanceof AuthFailure ? err.message : 'Das hat nicht geklappt.')
    } finally {
      setBusy(false)
    }
  }

  const waitingFor = sentTo ?? (pending && pending !== current ? pending : undefined)

  return (
    <div className={page.narrow}>
      <h1>Mein Konto</h1>
      {notice && <ResultBadge kind="correct" label={notice} />}

      <Card pop className={page.stack}>
        <h2>E-Mail-Adresse</h2>
        <p>
          Angemeldet als <strong>{current}</strong>
        </p>
        {waitingFor && (
          <Card tone="yellow-soft" className={page.stack}>
            <p>
              Wechsel zu <strong>{waitingFor}</strong> wartet auf Bestätigung.
            </p>
            <p>
              Wir haben Bestätigungslinks an deine bisherige und an die neue Adresse geschickt.
              Öffne beide Links – erst dann gilt die neue Adresse. Bis dahin meldest du dich weiter
              mit der bisherigen an.
            </p>
          </Card>
        )}
        <form className={page.stack} onSubmit={onSubmit} noValidate aria-label="E-Mail ändern">
          <Input
            label="Neue E-Mail-Adresse"
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          {error && <ResultBadge kind="wrong" label={error} />}
          <Button type="submit" className={page.start} disabled={busy}>
            {busy ? 'Bitte warten …' : 'E-Mail-Adresse ändern'}
          </Button>
        </form>
      </Card>

      <PasswordCard />
      <ImageStorage />
    </div>
  )
}

function PasswordCard() {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [repeat, setRepeat] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [done, setDone] = useState(false)

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setDone(false)
    if (!current) {
      setError('Bitte das bisherige Passwort eingeben.')
      return
    }
    if (next.length < MIN_LENGTH) {
      setError(`Das neue Passwort braucht mindestens ${MIN_LENGTH} Zeichen.`)
      return
    }
    if (next !== repeat) {
      setError('Die beiden neuen Passwörter stimmen nicht überein.')
      return
    }
    if (next === current) {
      setError('Das neue Passwort muss sich vom bisherigen unterscheiden.')
      return
    }
    setBusy(true)
    setError(undefined)
    try {
      await changePassword(current, next)
      setDone(true)
      setCurrent('')
      setNext('')
      setRepeat('')
    } catch (err) {
      setError(err instanceof AuthFailure ? err.message : 'Das hat nicht geklappt.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card pop className={page.stack}>
      <h2>Passwort</h2>
      <form className={page.stack} onSubmit={onSubmit} noValidate aria-label="Passwort ändern">
        <Input
          label="Bisheriges Passwort"
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
        />
        <Input
          label="Neues Passwort"
          type="password"
          autoComplete="new-password"
          hint={`Mindestens ${MIN_LENGTH} Zeichen`}
          value={next}
          onChange={(e) => setNext(e.target.value)}
        />
        <Input
          label="Neues Passwort wiederholen"
          type="password"
          autoComplete="new-password"
          value={repeat}
          onChange={(e) => setRepeat(e.target.value)}
        />
        {error && <ResultBadge kind="wrong" label={error} />}
        {done && <ResultBadge kind="correct" label="Dein Passwort wurde geändert." />}
        <Button type="submit" className={page.start} disabled={busy}>
          {busy ? 'Bitte warten …' : 'Passwort ändern'}
        </Button>
      </form>
    </Card>
  )
}
