import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { PlayerBackend } from '../../core/backend'
import { resolveSettings } from '../../core/settings'
import { createPlayerBackend } from '../../lib/gameBackend'
import { measureClockOffset } from '../../lib/serverTime'
import { Card } from '../../ui'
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
import { usePlayerGame } from './usePlayerGame'

/** SuS-Spielansicht (#/play/:gameId) */
export function PlayPage() {
  const { gameId = '' } = useParams()
  const backend = useMemo(() => createPlayerBackend(), [])
  const [offsetMs, setOffset] = useState(0)
  useEffect(() => {
    measureClockOffset().then(
      (m) => setOffset(m.offsetMs),
      () => undefined,
    )
  }, [])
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
        <span>{me.nickname}</span>
        {inQuestion && (
          <span>
            Frage {game.currentIndex + 1} / {game.questionCount}
          </span>
        )}
        {settings.scoring && game.status !== 'lobby' && (
          <span className={styles.topScore}>{Math.round(me.score).toLocaleString('de-DE')}</span>
        )}
      </div>

      {game.status === 'lobby' && <LobbyWait me={me} settings={settings} />}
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
