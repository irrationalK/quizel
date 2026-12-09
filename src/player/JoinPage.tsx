import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import page from '../app/Page.module.css'
import { NICKNAME_MAX, NICKNAME_MIN, type LobbyInfo, type PlayerBackend } from '../core/backend'
import { generateNickname } from '../core/names'
import { createPlayerBackend } from '../lib/gameBackend'
import { isSupabaseConfigured } from '../lib/supabase'
import { Button, Card, Input, Sticker } from '../ui'
import { rememberPin } from './pinMemory'

const NAME_MIN = NICKNAME_MIN
const NAME_MAX = NICKNAME_MAX

/** Ziel des QR-Codes (#/join/:pin): Spiel suchen und beitreten. */
export function JoinPage() {
  const { pin = '' } = useParams()
  const backend = useMemo(() => (isSupabaseConfigured ? createPlayerBackend() : null), [])
  if (!backend) {
    return (
      <div className={page.narrow}>
        <Card tone="red-soft">Beitreten ist in diesem Build nicht möglich.</Card>
      </div>
    )
  }
  return <JoinGame backend={backend} pin={pin} />
}

type Lookup = { state: 'loading' } | { state: 'missing' } | { state: 'found'; info: LobbyInfo }

export function JoinGame({ backend, pin }: { backend: PlayerBackend; pin: string }) {
  const navigate = useNavigate()
  const [lookup, setLookup] = useState<Lookup>({ state: 'loading' })
  const [nickname, setNickname] = useState('')
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)

  // Spiel suchen; wer schon beigetreten ist (gleiche anonyme Sitzung), kommt direkt zurück ins Spiel
  useEffect(() => {
    let active = true
    ;(async () => {
      try {
        const info = await backend.lookupGame(pin)
        if (!active) return
        if (!info) return setLookup({ state: 'missing' })
        if (info.alreadyJoined) {
          const joined = await backend.joinGame(pin, null)
          rememberPin(joined.gameId, pin)
          if (active) navigate(`/play/${joined.gameId}`, { replace: true })
          return
        }
        setLookup({ state: 'found', info })
      } catch (e) {
        if (!active) return
        setLookup({ state: 'missing' })
        setError(e instanceof Error ? e.message : undefined)
      }
    })()
    return () => {
      active = false
    }
  }, [backend, pin, navigate])

  async function join(e: FormEvent) {
    e.preventDefault()
    if (lookup.state !== 'found') return
    const free = lookup.info.nicknameMode === 'free'
    const name = nickname.trim()
    if (free && (name.length < NAME_MIN || name.length > NAME_MAX)) {
      setError(`Der Name muss ${NAME_MIN} bis ${NAME_MAX} Zeichen lang sein.`)
      return
    }
    setBusy(true)
    setError(undefined)
    try {
      const joined = await backend.joinGame(pin, free ? name : null)
      rememberPin(joined.gameId, pin)
      navigate(`/play/${joined.gameId}`, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Beitreten hat nicht geklappt.')
      setBusy(false)
    }
  }

  if (lookup.state === 'loading') {
    return (
      <div className={page.narrow}>
        <p className={page.muted}>Suche Spiel …</p>
      </div>
    )
  }

  if (lookup.state === 'missing') {
    return (
      <div className={page.narrow}>
        <Card tone="red-soft" pop className={page.stack}>
          <h2>Spiel nicht gefunden</h2>
          <p>{error ?? `Zur PIN ${pin} gibt es kein laufendes Spiel. Prüfe die PIN am Beamer.`}</p>
        </Card>
        <Link to="/">Andere PIN eingeben</Link>
      </div>
    )
  }

  const { info } = lookup
  const unsupported = info.mode === 'team' || info.nicknameMode === 'roster'
  // nach Spielbeginn entfernt: kein erneuter Beitritt
  if (info.kicked && info.status !== 'lobby') {
    return (
      <div className={page.narrow}>
        <Card tone="red-soft" pop className={page.stack}>
          <h2>Du wurdest entfernt</h2>
          <p>Die Lehrkraft hat dich aus diesem Spiel entfernt. Du kannst nicht mehr mitspielen.</p>
        </Card>
        <Link to="/">Zur Startseite</Link>
      </div>
    )
  }

  return (
    <div className={page.narrow}>
      <Card pop className={page.stack}>
        <Sticker tone="blue" rotate={-2} className={page.start}>
          PIN {pin}
        </Sticker>
        <h1>{info.title}</h1>
        {info.kicked && (
          <p role="status">
            Du wurdest aus dem Spiel entfernt. Wähle einen neuen Namen, um wieder beizutreten.
          </p>
        )}
        {!info.joinable ? (
          <p>Das Spiel hat schon begonnen – späte Beitritte sind ausgeschaltet.</p>
        ) : unsupported ? (
          <p>Teamspiele kommen in einer späteren Version.</p>
        ) : (
          <form onSubmit={join} noValidate className={page.stack}>
            {info.nicknameMode === 'free' ? (
              <>
                <Input
                  label="Dein Spitzname"
                  hint="Kein echter Name nötig – 2 bis 20 Zeichen."
                  autoComplete="off"
                  autoCapitalize="words"
                  maxLength={NAME_MAX}
                  value={nickname}
                  error={error}
                  onChange={(e) => {
                    setNickname(e.target.value)
                    setError(undefined)
                  }}
                />
                <Button
                  tone="paper"
                  size="sm"
                  className={page.start}
                  onClick={() => {
                    setNickname(generateNickname(() => false).nickname)
                    setError(undefined)
                  }}
                >
                  Zufallsname vorschlagen
                </Button>
              </>
            ) : (
              <>
                <p>Du bekommst einen Zufallsnamen, z. B. „Schlauer Igel“.</p>
                {error && (
                  <p role="alert" className={page.muted}>
                    {error}
                  </p>
                )}
              </>
            )}
            {info.anonymity !== 'off' && (
              <p className={page.muted}>Anonymes Spiel: Am Beamer erscheint dein Name nicht.</p>
            )}
            <Button type="submit" tone="yellow" size="lg" block disabled={busy}>
              {busy ? 'Trete bei …' : 'Beitreten'}
            </Button>
          </form>
        )}
      </Card>
      <Link to="/">Andere PIN eingeben</Link>
    </div>
  )
}
