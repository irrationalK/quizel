import { FitStage } from './FitStage'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import type { GameRow, HostBackend } from '../../core/backend'
import { nextPhase, startIndexFor } from '../../core/gameFlow'
import { DEFAULT_SETTINGS, resolveSettings } from '../../core/settings'
import type { BaseQuestion } from '../../core/types'
import { createHostBackend } from '../../lib/gameBackend'
import { getGameQuestions } from '../../lib/gameResults'
import { getQuiz } from '../../lib/quizzes'
import { useClockOffset } from '../../lib/useClockOffset'
import { getLogicFor } from '../../questions/logicRegistry'
import { Button, Logo, Menu, Sticker, useConfirm } from '../../ui'
import { usePageTitle } from '../../ui/pageTitle'
import styles from './HostGame.module.css'
import { formatPin } from './joinUrl'
import { FinishedStage, LeaderboardStage, LobbyView, QuestionView, RevealStage } from './PhaseViews'
import { EndGameDialog } from './EndGameDialog'
import { PlayerManager } from './PlayerManager'
import { useHostGame } from './useHostGame'

/** Fragen, wie sie beim Start galten (Schnappschuss); ältere Spiele ohne: aus dem Quiz. */
async function loadQuizQuestions(game: GameRow): Promise<BaseQuestion[]> {
  const snapshot = await getGameQuestions(game.id)
  if (snapshot) return snapshot
  if (!game.quizId) throw new Error('Das Quiz zu diesem Spiel wurde gelöscht.')
  return (await getQuiz(game.quizId)).questions
}

/** Host-/Beamer-Ansicht (#/host/game/:id) */
export function HostGamePage() {
  const { id = '' } = useParams()
  const backend = useMemo(() => createHostBackend(), [])
  return <HostGame backend={backend} gameId={id} loadQuestions={loadQuizQuestions} resultsLink />
}

function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen()
  else void document.documentElement.requestFullscreen?.().catch(() => undefined)
}

type Props = {
  backend: HostBackend
  gameId: string
  loadQuestions(game: GameRow): Promise<BaseQuestion[]>
  offsetMs?: number
  /** am Ende „Zur Auswertung“ anbieten (nicht im Testmodus) */
  resultsLink?: boolean
}

export function HostGame({
  backend,
  gameId,
  loadQuestions,
  offsetMs: fixedOffset,
  resultsLink = false,
}: Props) {
  const navigate = useNavigate()
  const measured = useClockOffset()
  const offsetMs = fixedOffset ?? measured
  const host = useHostGame({ backend, gameId, loadQuestions, offsetMs })
  const { confirm, dialog } = useConfirm()
  const { game, questions, players, answerCount } = host
  usePageTitle(game && `Beamer: ${game.quizTitle}`)

  const rawSettings = game?.settings
  const settings = useMemo(() => resolveSettings(rawSettings), [rawSettings])
  const [managing, setManaging] = useState(false)
  const [ending, setEnding] = useState(false)
  const activePlayers = host.eligible.length

  const primary = useMemo(() => {
    if (!game || !questions) return null
    switch (game.status) {
      case 'lobby': {
        const start = startIndexFor(settings, questions.length)
        return {
          label: start > 0 ? `Start bei Frage ${start + 1}` : 'Start',
          disabled: activePlayers === 0,
        }
      }
      case 'question':
        return {
          label: getLogicFor(questions[game.currentIndex]).hasAnswer ? 'Zeit beenden' : 'Weiter',
        }
      case 'closed':
        return { label: 'Auflösen' }
      case 'reveal':
      case 'leaderboard': {
        const next = nextPhase(
          { status: game.status, index: game.currentIndex, round: game.round },
          { questions, settings, logicFor: getLogicFor, mode: game.mode },
        )
        const label =
          next.status === 'leaderboard'
            ? 'Rangliste'
            : next.status === 'finished'
              ? settings.scoring && (game.mode === 'team' || settings.anonymity === 'off')
                ? 'Zum Podium'
                : 'Quiz beenden'
              : 'Nächste Frage'
        return { label, ends: next.status === 'finished' }
      }
      case 'finished':
        return null
    }
  }, [game, questions, settings, activePlayers])

  // Teamspiel: Spieler ohne Team vor dem Start nachfragen
  const unassigned =
    game?.mode === 'team'
      ? players.filter((p) => !p.kicked && !host.teams.some((t) => t.id === p.teamId)).length
      : 0

  const onPrimary = useCallback(() => {
    if (!primary || primary.disabled || host.busy) return
    if (game?.status === 'lobby' && unassigned > 0) {
      void confirm({
        title: 'Trotzdem starten?',
        message:
          unassigned === 1
            ? '1 Person hat noch kein Team und bekommt keine Teampunkte.'
            : `${unassigned} Personen haben noch kein Team und bekommen keine Teampunkte.`,
        confirmLabel: 'Starten',
      }).then((ok) => ok && host.advance())
      return
    }
    host.advance()
  }, [primary, host, game?.status, unassigned, confirm])

  // Tastatur: Leertaste = weiter, F = Vollbild
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return
      // Tasten in einem offenen Fenster oder Menü gehören dorthin
      if (t?.closest('dialog, [role="menu"]')) return
      if (e.key === ' ') {
        e.preventDefault()
        onPrimary()
      } else if (e.key === 'f' || e.key === 'F') {
        toggleFullscreen()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onPrimary])

  if (host.error && !game) {
    return (
      <div className={`beamer ${styles.stage}`}>
        <div className={styles.center}>
          <p role="alert">{host.error}</p>
          <Link to="/host">Zur Bibliothek</Link>
        </div>
      </div>
    )
  }
  if (!game || !questions) {
    return (
      <div className={`beamer ${styles.stage}`}>
        <p className={styles.center}>Lade Spiel …</p>
      </div>
    )
  }

  // vorzeitig beenden – nicht, wenn „Weiter“ ohnehin zum Ende führt
  const canEnd = game.status !== 'lobby' && game.status !== 'finished' && !primary?.ends
  const question = game.publicQuestion
  const inQuestion = game.currentIndex >= 0 && game.status !== 'lobby' && game.status !== 'finished'

  return (
    <div className={`beamer ${styles.stage}`}>
      <header className={styles.top}>
        <span className={styles.topLeft}>
          <Link to="/host" className={styles.logoLink} aria-label="Quizel – zur Bibliothek">
            <Logo />
          </Link>
          <span className={styles.title}>{game.quizTitle}</span>
        </span>
        <span className={styles.topRight}>
          {settings.anonymity !== 'off' && (
            <Sticker tone="blue-soft" rotate={-2}>
              anonym
            </Sticker>
          )}
          {!settings.scoring && (
            <Sticker tone="sand" rotate={2}>
              ohne Punkte
            </Sticker>
          )}
          {inQuestion && (
            <span className={styles.counter}>
              Frage {game.currentIndex + 1} / {game.questionCount}
            </span>
          )}
          {game.status !== 'lobby' && game.status !== 'finished' && (
            <span className={styles.smallPin}>PIN {formatPin(game.pin)}</span>
          )}
        </span>
      </header>

      <main className={`${styles.main} ${game.status === 'lobby' ? styles.mainScroll : ''}`}>
        {game.status === 'lobby' && (
          <LobbyView
            game={game}
            players={players}
            teams={host.teams}
            onMove={(playerId, teamId) =>
              void host.setPlayerTeam(playerId, teamId).catch(() => undefined)
            }
            onShuffle={host.shuffleTeams}
            settings={settings}
            choice={{ ...DEFAULT_SETTINGS, ...rawSettings }}
            onSettings={(s) => void host.updateSettings(s)}
          />
        )}
        {(game.status === 'question' || game.status === 'closed') && question && (
          <QuestionView
            game={game}
            question={question}
            answerCount={answerCount}
            playerCount={activePlayers}
            offsetMs={offsetMs}
            teams={host.teams}
            players={host.eligible}
            answeredIds={host.answeredIds}
          />
        )}
        {(game.status === 'reveal' ||
          game.status === 'leaderboard' ||
          game.status === 'finished') && (
          <FitStage>
            {game.status === 'reveal' && question && (
              <RevealStage game={game} question={question} />
            )}
            {game.status === 'leaderboard' && game.leaderboard && (
              <LeaderboardStage board={game.leaderboard} settings={settings} />
            )}
            {game.status === 'finished' && (
              <FinishedStage game={game} settings={settings} questions={questions} />
            )}
          </FitStage>
        )}
      </main>

      <footer className={styles.controls}>
        {host.error && (
          <span role="alert" className={styles.error}>
            {host.error}
          </span>
        )}
        <span className={styles.hint}>
          {game.status !== 'finished' && 'Leertaste = weiter · F = Vollbild'}
        </span>
        {game.status === 'finished' ? (
          <>
            <Link to="/host" className={styles.backLink}>
              Zur Bibliothek
            </Link>
            {resultsLink && (
              <Button
                size="lg"
                className={styles.primary}
                onClick={() => navigate(`/host/game/${game.id}/results`)}
              >
                Zur Auswertung
              </Button>
            )}
          </>
        ) : (
          <>
            {game.status === 'lobby' ? (
              <>
                <Button tone="paper" onClick={() => setManaging(true)}>
                  Spieler
                </Button>
                <Button tone="paper" onClick={toggleFullscreen}>
                  Vollbild
                </Button>
              </>
            ) : (
              <Menu
                label="Mehr ▴"
                up
                items={[
                  { label: 'Spieler', onSelect: () => setManaging(true) },
                  { label: 'Vollbild', onSelect: toggleFullscreen },
                  ...(canEnd
                    ? [
                        {
                          label: 'Quiz beenden',
                          onSelect: () => setEnding(true),
                          disabled: host.busy,
                          separated: true,
                        },
                      ]
                    : []),
                ]}
              />
            )}
            {(game.status === 'question' || game.status === 'closed') && (
              <Button tone="paper" disabled={host.busy} onClick={host.skip}>
                Überspringen
              </Button>
            )}
            {primary && (
              <Button
                size="lg"
                className={styles.primary}
                disabled={host.busy || primary.disabled}
                onClick={onPrimary}
              >
                {primary.label}
              </Button>
            )}
          </>
        )}
      </footer>
      {ending && (
        <EndGameDialog
          running={game.status === 'question' || game.status === 'closed'}
          onConfirm={() => {
            setEnding(false)
            host.endGame()
          }}
          onClose={() => setEnding(false)}
        />
      )}
      {managing && (
        <PlayerManager
          players={players}
          anonymous={settings.anonymity !== 'off'}
          onKick={host.kickPlayer}
          onRename={host.renamePlayer}
          teams={game.mode === 'team' ? host.teams : []}
          onTeam={host.setPlayerTeam}
          rosterCodes={host.rosterCodes}
          onAssign={host.assignRosterName}
          onClose={() => setManaging(false)}
        />
      )}
      {dialog}
    </div>
  )
}
