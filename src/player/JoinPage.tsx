import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import page from '../app/Page.module.css'
import {
  NICKNAME_MAX,
  NICKNAME_MIN,
  type JoinOptions,
  type LobbyInfo,
  type PlayerBackend,
} from '../core/backend'
import { generateNickname } from '../core/names'
import { createPlayerBackend } from '../lib/gameBackend'
import { isSupabaseConfigured } from '../lib/supabase'
import { Animal, Button, Card, FitTitle, Input, Sticker } from '../ui'
import styles from './Join.module.css'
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
  const [code, setCode] = useState<string | null>(null)
  const [teamId, setTeamId] = useState<string | null>(null)
  const [error, setError] = useState<string>()
  const [busy, setBusy] = useState(false)
  // Rückfrage „Bist du wirklich …?“ bei Namen/Kürzeln aus einer Liste
  const [confirming, setConfirming] = useState(false)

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

  function submit(e: FormEvent) {
    e.preventDefault()
    void join(false)
  }

  async function join(confirmed: boolean) {
    if (lookup.state !== 'found') return
    const { info } = lookup
    const free = info.nicknameMode === 'free'
    const name = nickname.trim()
    if (info.nicknameMode === 'roster' && !code) {
      setError(
        info.teamAssignment !== 'roster'
          ? 'Bitte tippe deinen Namen an.'
          : 'Bitte tippe dein Kürzel an.',
      )
      return
    }
    if (free && (name.length < NAME_MIN || name.length > NAME_MAX)) {
      setError(`Der Name muss ${NAME_MIN} bis ${NAME_MAX} Zeichen lang sein.`)
      return
    }
    if (info.teamAssignment === 'choose' && !teamId) {
      setError('Bitte wähle ein Team.')
      return
    }
    if (info.nicknameMode === 'roster' && !confirmed) {
      setError(undefined)
      setConfirming(true)
      return
    }
    const options: JoinOptions = {
      code: info.nicknameMode === 'roster' ? code : null,
      teamId: info.teamAssignment === 'choose' ? teamId : null,
    }
    setBusy(true)
    setError(undefined)
    try {
      const joined = await backend.joinGame(pin, free ? name : null, options)
      rememberPin(joined.gameId, pin)
      navigate(`/play/${joined.gameId}`, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Beitreten hat nicht geklappt.')
      setBusy(false)
      setConfirming(false)
      // Kürzel inzwischen vergeben: Liste neu laden
      if (err instanceof Error && 'code' in err && err.code === 'code_taken') {
        setCode(null)
        const info = await backend.lookupGame(pin).catch(() => null)
        if (info) setLookup({ state: 'found', info })
      }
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
        <FitTitle>{info.title}</FitTitle>
        {info.kicked && (
          <p role="status">
            Du wurdest aus dem Spiel entfernt. Wähle einen neuen Namen, um wieder beizutreten.
          </p>
        )}
        {!info.joinable ? (
          <p>Das Spiel hat schon begonnen – späte Beitritte sind ausgeschaltet.</p>
        ) : confirming && code ? (
          <div className={page.stack}>
            <p className={styles.confirm}>
              Bist du wirklich <strong>{code}</strong>?
            </p>
            <p className={page.muted}>
              Wähle nur deinen eigenen {info.teamAssignment !== 'roster' ? 'Namen' : 'Kürzel'} –
              deine Antworten werden unter diesem Namen gespeichert.
            </p>
            <Button size="lg" block disabled={busy} onClick={() => void join(true)}>
              {busy ? 'Trete bei …' : `Ja, ich bin ${code}`}
            </Button>
            <Button tone="paper" block disabled={busy} onClick={() => setConfirming(false)}>
              Nein, zurück
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className={page.stack}>
            {info.nicknameMode === 'roster' ? (
              <CodePicker
                names={info.teamAssignment !== 'roster'}
                codes={info.codes}
                value={code}
                onChange={(c) => {
                  setCode(c)
                  setError(undefined)
                }}
              />
            ) : info.nicknameMode === 'free' ? (
              <>
                <Input
                  label="Dein Spitzname"
                  hint="Kein echter Name nötig – 2 bis 20 Zeichen."
                  autoComplete="off"
                  autoCapitalize="words"
                  maxLength={NAME_MAX}
                  value={nickname}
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
              <p>Du bekommst einen Zufallsnamen, z. B. „Schlauer Igel“.</p>
            )}
            {info.teamAssignment === 'choose' && (
              <TeamPicker
                teams={info.teams}
                value={teamId}
                onChange={(t) => {
                  setTeamId(t)
                  setError(undefined)
                }}
              />
            )}
            {info.teamAssignment === 'random' && (
              <p className={page.muted}>Teamspiel: Du wirst automatisch einem Team zugeteilt.</p>
            )}
            {info.teamAssignment === 'manual' && (
              <p className={page.muted}>
                Teamspiel: Die Lehrkraft teilt dich gleich einem Team zu.
              </p>
            )}
            {error && (
              <p role="alert" className={styles.error}>
                {error}
              </p>
            )}
            {info.anonymity !== 'off' && (
              <p className={page.muted}>Anonymes Spiel: Am Beamer erscheint dein Name nicht.</p>
            )}
            <Button type="submit" size="lg" block disabled={busy}>
              {busy ? 'Trete bei …' : 'Beitreten'}
            </Button>
          </form>
        )}
      </Card>
      <Link to="/">Andere PIN eingeben</Link>
    </div>
  )
}

function CodePicker({
  names,
  codes,
  value,
  onChange,
}: {
  /** Namen aus einer Kursliste statt Kürzel einer Team-Liste */
  names: boolean
  codes: LobbyInfo['codes']
  value: string | null
  onChange(code: string): void
}) {
  const word = names ? 'Namen' : 'Kürzel'
  if (codes.length === 0) return <p>Für dieses Spiel gibt es keine {word}.</p>
  return (
    <fieldset className={styles.fieldset}>
      <legend className={styles.legend}>Tippe {names ? 'deinen Namen' : 'dein Kürzel'} an</legend>
      <div className={`${styles.codes} ${names ? styles.names : ''}`}>
        {codes.map((c) => (
          <button
            key={c.code}
            type="button"
            className={styles.code}
            disabled={c.taken}
            aria-pressed={value === c.code}
            title={c.taken ? 'schon vergeben' : undefined}
            onClick={() => onChange(c.code)}
          >
            {c.code}
          </button>
        ))}
      </div>
      <p className={styles.hint}>Ausgegraute {word} sind schon vergeben.</p>
    </fieldset>
  )
}

function TeamPicker({
  teams,
  value,
  onChange,
}: {
  teams: LobbyInfo['teams']
  value: string | null
  onChange(teamId: string): void
}) {
  return (
    <fieldset className={styles.fieldset}>
      <legend className={styles.legend}>Wähle dein Team</legend>
      <div className={styles.teams}>
        {teams.map((t) => (
          <button
            key={t.id}
            type="button"
            className={styles.team}
            style={{ ['--team' as string]: `var(--${t.color ?? 'sand'})` }}
            aria-pressed={value === t.id}
            onClick={() => onChange(t.id)}
          >
            <Animal kind={t.icon} color="var(--paper)" size={40} />
            <span>{t.name}</span>
          </button>
        ))}
      </div>
    </fieldset>
  )
}
