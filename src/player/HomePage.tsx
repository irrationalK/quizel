import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { LegalLinks } from '../app/LegalLinks'
import page from '../app/Page.module.css'
import type { PlayerBackend } from '../core/backend'
import { createPlayerBackend } from '../lib/gameBackend'
import { isSupabaseConfigured } from '../lib/supabase'
import { Button, Card, Highlight, Input } from '../ui'
import { forgetCurrentGame, recallCurrentGame } from './pinMemory'

const PIN_LENGTH = 6

/**
 * Startseite für SuS: PIN eingeben. Wer auf diesem Gerät gerade in einem laufenden Spiel ist
 * (z. B. über das Logo hierher gekommen), wird zurück ins Spiel geleitet.
 */
export function HomePage({
  backend = isSupabaseConfigured ? createPlayerBackend : null,
}: {
  /** zum Prüfen des gemerkten Spiels; null = nicht prüfen */
  backend?: (() => PlayerBackend) | null
}) {
  const navigate = useNavigate()
  useEffect(() => {
    const gameId = recallCurrentGame()
    if (!gameId || !backend) return
    let active = true
    const player = backend()
    Promise.all([player.getGame(gameId), player.getMyPlayer(gameId)]).then(
      ([game, me]) => {
        if (!active) return
        if (game.status !== 'finished' && me && !me.kicked) {
          navigate(`/play/${gameId}`, { replace: true })
        } else forgetCurrentGame(gameId)
      },
      () => forgetCurrentGame(gameId),
    )
    return () => {
      active = false
    }
  }, [backend, navigate])
  const [pin, setPin] = useState('')
  const [error, setError] = useState<string>()

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    if (pin.length !== PIN_LENGTH) {
      setError(`Die PIN hat ${PIN_LENGTH} Ziffern.`)
      return
    }
    navigate(`/join/${pin}`)
  }

  return (
    <div className={page.narrow}>
      <h1>
        Mach <Highlight>mit!</Highlight>
      </h1>
      <Card pop>
        <form onSubmit={onSubmit} noValidate className={page.stack}>
          <Input
            label="Spiel-PIN"
            mono
            inputMode="numeric"
            autoComplete="off"
            placeholder="000000"
            maxLength={PIN_LENGTH}
            value={pin}
            error={error}
            onChange={(e) => {
              setPin(e.target.value.replace(/\D/g, '').slice(0, PIN_LENGTH))
              setError(undefined)
            }}
          />
          <Button type="submit" size="lg" block>
            Los geht’s
          </Button>
        </form>
      </Card>
      <p className={page.muted}>Die PIN steht am Beamer. Du kannst auch den QR-Code scannen.</p>
      <p className={page.muted}>
        Für Lehrkräfte: <Link to="/login">Anmelden</Link> ·{' '}
        <Link to="/login/registrieren">Registrieren</Link>
      </p>
      <LegalLinks />
    </div>
  )
}
