import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../app/auth/AuthContext'
import { NotTeacherNotice } from '../app/auth/NotTeacherNotice'
import page from '../app/Page.module.css'
import { AuthFailure, checkInviteCode, signUpTeacher } from '../lib/auth'
import { Button, Card, Input, ResultBadge } from '../ui'

const MIN_LENGTH = 8

/** Registrierung als Lehrkraft mit E-Mail, Passwort und Einladungscode. */
export function RegisterPage() {
  const { configured, loading, signedIn, isTeacher } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const [sentTo, setSentTo] = useState<string>()

  if (isTeacher) return <Navigate to="/host" replace />
  if (signedIn && !loading && !sentTo) return <NotTeacherNotice />

  if (!configured) {
    return (
      <div className={page.narrow}>
        <Card tone="red-soft">
          <h2>Registrieren nicht verfügbar</h2>
          <p>Supabase ist in diesem Build nicht konfiguriert.</p>
        </Card>
      </div>
    )
  }

  function problem(): string | undefined {
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return 'Bitte eine gültige E-Mail-Adresse eingeben.'
    }
    if (password.length < MIN_LENGTH)
      return `Das Passwort braucht mindestens ${MIN_LENGTH} Zeichen.`
    if (password !== repeat) return 'Die beiden Passwörter stimmen nicht überein.'
    if (!code.trim()) return 'Bitte den Einladungscode eingeben.'
    return undefined
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    const p = problem()
    if (p) {
      setError(p)
      return
    }
    setBusy(true)
    setError(undefined)
    try {
      if (!(await checkInviteCode(code))) {
        setError('Der Einladungscode ist ungültig oder abgelaufen.')
        return
      }
      const result = await signUpTeacher(email, password, code)
      // sofort angemeldet: die Weiterleitung übernimmt isTeacher oben
      if (result === 'confirm') setSentTo(email.trim())
    } catch (err) {
      setError(err instanceof AuthFailure ? err.message : 'Das hat nicht geklappt.')
    } finally {
      setBusy(false)
    }
  }

  if (sentTo) {
    return (
      <div className={page.narrow}>
        <h1>Fast geschafft</h1>
        <Card pop className={page.stack}>
          <ResultBadge kind="correct" label="E-Mail verschickt" />
          <p>
            Wir haben eine E-Mail an <strong>{sentTo}</strong> geschickt. Bitte öffne den Link
            darin, um deine Adresse zu bestätigen. Danach bist du angemeldet und kannst loslegen.
          </p>
          <p className={page.muted}>
            Keine E-Mail da? Schau auch im Spam-Ordner nach. Gibt es zu der Adresse schon ein Konto,
            kommt keine neue E-Mail – dann einfach anmelden.
          </p>
          <Link to="/login">Zur Anmeldung</Link>
        </Card>
      </div>
    )
  }

  return (
    <div className={page.narrow}>
      <h1>Registrieren</h1>
      <Card pop>
        <form className={page.stack} onSubmit={onSubmit} noValidate aria-label="Registrieren">
          <Input
            label="E-Mail"
            type="email"
            autoComplete="email"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <Input
            label="Passwort"
            type="password"
            autoComplete="new-password"
            hint={`Mindestens ${MIN_LENGTH} Zeichen`}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <Input
            label="Passwort wiederholen"
            type="password"
            autoComplete="new-password"
            value={repeat}
            onChange={(e) => setRepeat(e.target.value)}
          />
          <Input
            label="Einladungscode"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            hint="Den Code bekommst du von der Administration."
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
          {error && <ResultBadge kind="wrong" label={error} />}
          <Button type="submit" size="lg" block disabled={busy}>
            {busy ? 'Bitte warten …' : 'Konto erstellen'}
          </Button>
        </form>
      </Card>
      <p className={page.muted}>
        Schon ein Konto? <Link to="/login">Anmelden</Link>
      </p>
      <p className={page.muted}>
        Nur für Lehrkräfte. SuS brauchen kein Konto – sie treten mit der PIN bei.
      </p>
    </div>
  )
}
