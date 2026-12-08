import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../app/auth/AuthContext'
import page from '../app/Page.module.css'
import { AuthFailure, updatePassword } from '../lib/auth'
import { Button, Card, Input, ResultBadge } from '../ui'

const MIN_LENGTH = 8

/** Neues Passwort setzen (Ziel des Links aus „Passwort vergessen“). */
export function NewPasswordPage() {
  const { loading, isTeacher } = useAuth()
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [repeat, setRepeat] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()

  if (loading) {
    return <p className={page.muted}>Lade …</p>
  }

  if (!isTeacher) {
    return (
      <div className={page.narrow}>
        <Card tone="red-soft" className={page.stack}>
          <h2>Link ungültig</h2>
          <p>Der Link ist abgelaufen oder wurde schon benutzt.</p>
          <Link to="/login">Neuen Link anfordern</Link>
        </Card>
      </div>
    )
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (password.length < MIN_LENGTH) {
      setError(`Das Passwort braucht mindestens ${MIN_LENGTH} Zeichen.`)
      return
    }
    if (password !== repeat) {
      setError('Die beiden Passwörter stimmen nicht überein.')
      return
    }
    setBusy(true)
    setError(undefined)
    try {
      await updatePassword(password)
      navigate('/host', { replace: true })
    } catch (err) {
      setError(err instanceof AuthFailure ? err.message : 'Das hat nicht geklappt.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={page.narrow}>
      <h1>Neues Passwort</h1>
      <Card pop>
        <form className={page.stack} onSubmit={onSubmit} noValidate>
          <Input
            label="Neues Passwort"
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
          {error && <ResultBadge kind="wrong" label={error} />}
          <Button type="submit" size="lg" block disabled={busy}>
            {busy ? 'Bitte warten …' : 'Passwort speichern'}
          </Button>
        </form>
      </Card>
    </div>
  )
}
