import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import type { PlayerBackend } from '../../core/backend'
import { resolveSettings } from '../../core/settings'
import { joinedDuringRound2 } from '../../core/teamRound'
import { useTransitionLeft } from '../../lib/useTransitionLeft'
import { getModule } from '../../questions/registry'
import { createPlayerBackend } from '../../lib/gameBackend'
import { useClockOffset } from '../../lib/useClockOffset'
import { Animal, Button, Card, CountUp, Loading } from '../../ui'
import { forgetCurrentGame, recallPin, rememberCurrentGame } from '../pinMemory'
import {
  AnsweredWait,
  ClosedWait,
  FinishedPlay,
  LateJoinWait,
  LobbyWait,
  QuestionPlay,
  RankPlay,
  RevealPlay,
  RoundSticker,
  TeamTransition,
} from './PhaseViews'
import styles from './Play.module.css'
import { useDraftSaver } from './useDraftSaver'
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
  const round2 = !!game?.publicQuestion?.teamRound && game.status === 'question' && game.round === 2
  const transitionLeft = useTransitionLeft(round2 ? game : null, offsetMs)
  // Letzter Stand wird gewertet: angefangene Antworten als Entwurf speichern
  const live =
    !!game &&
    !!me &&
    game.status === 'question' &&
    game.publicQuestion?.index === game.currentIndex &&
    !!getModule(game.publicQuestion.type)?.hasAnswer &&
    !state.current &&
    !(round2 && joinedDuringRound2(game, me))
  const drafts = useDraftSaver(backend, game, live, offsetMs)
  // Teamrunde: die vorausgewählte Antwort aus Runde 1 gilt auch ohne „Bestätigen“
  const preselect =
    live && round2 && drafts.restored === null ? (state.round1?.payload ?? null) : null
  const preselectKey = preselect !== null && game ? `${game.id}:${game.currentIndex}` : null
  const { save: saveDraft } = drafts
  useEffect(() => {
    if (preselectKey) saveDraft(preselect, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- einmal je Frage
  }, [preselectKey, saveDraft])

  // Laufendes Spiel merken (Logo → Startseite führt zurück hierher), beendetes vergessen
  const finished = game?.status === 'finished'
  const active = !!game && !!me && !state.kicked && !state.fatal && !finished
  const gameStatus = game?.status
  const gameIndex = game?.currentIndex
  useEffect(() => {
    if (active) rememberCurrentGame(gameId)
    else if (finished || state.kicked || state.fatal) forgetCurrentGame(gameId)
  }, [active, finished, state.kicked, state.fatal, gameId, gameStatus, gameIndex])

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
        <Loading label="Lade Spiel …" />
      </div>
    )
  }

  const settings = resolveSettings(game.settings)
  const question =
    game.publicQuestion && game.publicQuestion.index === game.currentIndex
      ? game.publicQuestion
      : null
  const inQuestion = game.status !== 'lobby' && game.status !== 'finished'
  // Sicherheitsabfrage nur bei Fragen mit richtiger Antwort (nicht Umfrage/Infofolie)
  const askConfidence =
    settings.confidence === 'ask' && !!question && !!getModule(question.type)?.scored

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
          <span className={styles.topScore}>
            <CountUp value={Math.round(me.score)} />
          </span>
        )}
      </div>

      {game.status === 'lobby' && (
        <LobbyWait me={me} settings={settings} teamMode={game.mode === 'team'} team={state.team} />
      )}
      {game.status === 'question' &&
        question &&
        (round2 && joinedDuringRound2(game, me) ? (
          <LateJoinWait />
        ) : round2 && transitionLeft > 0 ? (
          <TeamTransition
            team={state.team}
            // Sicherheitsabfrage zu Runde 1 noch während des Übergangs
            confidence={state.round1?.confidence}
            onConfidence={
              askConfidence && state.round1 ? (c) => void state.setConfidence(c) : undefined
            }
          />
        ) : state.current ? (
          <>
            {question.teamRound && <RoundSticker round={game.round} />}
            <AnsweredWait
              confidence={state.current.confidence}
              onConfidence={
                askConfidence && game.round === 1 ? (c) => void state.setConfidence(c) : undefined
              }
            />
          </>
        ) : (
          <QuestionPlay
            game={game}
            question={question}
            me={me}
            settings={settings}
            offsetMs={offsetMs}
            submitting={state.submitting}
            notice={state.notice}
            onSubmit={(payload) => {
              drafts.cancel()
              void state.submit(payload)
            }}
            onDraft={(payload) => drafts.save(payload)}
            ready={drafts.restored !== undefined}
            initialAnswer={drafts.restored ?? (round2 ? (state.round1?.payload ?? null) : null)}
            team={state.teamHint}
            alone={!me.teamId || (state.teamHint !== null && state.teamHint.members <= 1)}
          />
        ))}
      {game.status === 'closed' && (
        <ClosedWait
          answered={state.current !== null}
          autoSubmitted={state.current?.autoSubmitted === true}
          // Sicherheitsabfrage (nur Runde 1) geht noch bis zur Auflösung
          confidence={state.current?.confidence}
          onConfidence={
            askConfidence && game.round === 1 ? (c) => void state.setConfidence(c) : undefined
          }
        />
      )}
      {game.status === 'reveal' && question && (
        <RevealPlay
          game={game}
          question={question}
          answer={state.current}
          settings={settings}
          round1={state.round1}
        />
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
