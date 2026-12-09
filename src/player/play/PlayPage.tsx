import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import type { PlayerBackend } from '../../core/backend'
import { resolveSettings } from '../../core/settings'
import { createPlayerBackend } from '../../lib/gameBackend'
import { useClockOffset } from '../../lib/useClockOffset'
import { Animal, Button, Card } from '../../ui'
import { recallPin } from '../pinMemory'
import {
  AnsweredWait,
  ClosedWait,
  FinishedPlay,
  LobbyWait,
  QuestionPlay,
  RankPlay,
  RevealPlay,
} from './PhaseViews'
import styles from './Play.module.css'
import { PLAYER_POLL_MS, usePlayerGame } from './usePlayerGame'

/** SuS-Spielansicht (#/play/:gameId) */
export function PlayPage() {
  const { gameId = '' } = useParams()
  const backend = useMemo(() => createPlayerBackend(), [])
  const offsetMs = useClockOffset()
  return <PlayGame backend={backend} gameId={gameId} offsetMs={offsetMs} />
}

export function PlayGame({
  backend,
  gameId,
  offsetMs,
}: {
  backend: PlayerBackend
  gameId: string
  offsetMs: number
}) {
  const state = usePlayerGame(backend, gameId)
  const { game, me } = state

  if (state.kicked) {
    return <KickedNotice backend={backend} gameId={gameId} pin={game?.pin ?? recallPin(gameId)} />
  }
  if (state.fatal) {
    return (
      <div className={styles.shell}>
        <Card tone="red-soft" className={styles.center}>
          <h2>Das hat nicht geklappt</h2>
          <p>{state.fatal}</p>
        </Card>
        <Link to="/">Zur Startseite</Link>
      </div>
    )
  }
  if (!game || !me) {
    return (
      <div className={styles.shell}>
        <p className={styles.muted}>Lade Spiel …</p>
      </div>
    )
  }

  const settings = resolveSettings(game.settings)
  const question =
    game.publicQuestion && game.publicQuestion.index === game.currentIndex
      ? game.publicQuestion
      : null
  const inQuestion = game.status !== 'lobby' && game.status !== 'finished'

  return (
    <div className={styles.shell}>
      {state.offline && (
        <p className={styles.offline} role="status">
          Verbindung wird wiederhergestellt …
        </p>
      )}
      <div className={styles.top}>
        <span className={styles.me}>
          {state.team ? (
            <Animal
              kind={state.team.icon}
              color={`var(--${state.team.color ?? 'sand'})`}
              size={24}
              title={`Team ${state.team.name}`}
            />
          ) : (
            <Animal kind={me.avatar} size={24} />
          )}
          {me.nickname}
        </span>
        {inQuestion && (
          <span>
            Frage {game.currentIndex + 1} / {game.questionCount}
          </span>
        )}
        {settings.scoring && game.status !== 'lobby' && (
          <span className={styles.topScore}>{Math.round(me.score).toLocaleString('de-DE')}</span>
        )}
      </div>

      {game.status === 'lobby' && (
        <LobbyWait me={me} settings={settings} teamMode={game.mode === 'team'} team={state.team} />
      )}
      {game.status === 'question' &&
        question &&
        (state.current ? (
          <AnsweredWait />
        ) : (
          <QuestionPlay
            game={game}
            question={question}
            me={me}
            settings={settings}
            offsetMs={offsetMs}
            submitting={state.submitting}
            notice={state.notice}
            onSubmit={(payload) => void state.submit(payload)}
          />
        ))}
      {game.status === 'closed' && <ClosedWait answered={state.current !== null} />}
      {game.status === 'reveal' && question && (
        <RevealPlay game={game} question={question} answer={state.current} settings={settings} />
      )}
      {game.status === 'leaderboard' && <RankPlay game={game} me={me} />}
      {game.status === 'finished' && (
        <FinishedPlay game={game} me={me} answers={state.answers} settings={settings} />
      )}
    </div>
  )
}

/**
 * Hinweis nach dem Entfernen. Vor Spielbeginn darf man mit neuem Namen wieder beitreten
 * (z. B. nach einem unpassenden Namen); danach bleibt die Ansicht hier stehen.
 */
function KickedNotice({
  backend,
  gameId,
  pin,
}: {
  backend: PlayerBackend
  gameId: string
  pin: string | null
}) {
  const navigate = useNavigate()
  const [canRejoin, setCanRejoin] = useState(false)

  useEffect(() => {
    if (!pin) return
    let active = true
    const check = () =>
      backend.lookupGame(pin).then(
        (info) => {
          if (!active) return
          setCanRejoin(
            Boolean(info && info.gameId === gameId && info.kicked && info.status === 'lobby'),
          )
        },
        () => undefined,
      )
    void check()
    // Spielbeginn erkennen: danach ist kein Neubeitritt mehr möglich
    const t = setInterval(check, PLAYER_POLL_MS)
    return () => {
      active = false
      clearInterval(t)
    }
  }, [backend, gameId, pin])

  return (
    <div className={styles.shell}>
      <Card tone="red-soft" className={styles.center}>
        <h2>Du wurdest entfernt</h2>
        <p>Die Lehrkraft hat dich aus diesem Spiel entfernt.</p>
        {canRejoin && pin && (
          <>
            <p>Das Spiel hat noch nicht begonnen – du kannst mit einem neuen Namen beitreten.</p>
            <Button size="lg" block onClick={() => navigate(`/join/${pin}`)}>
              Mit neuem Namen beitreten
            </Button>
          </>
        )}
      </Card>
      <Link to="/">Zur Startseite</Link>
    </div>
  )
}
