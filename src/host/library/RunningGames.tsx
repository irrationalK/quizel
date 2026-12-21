import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import page from '../../app/Page.module.css'
import { endGame, listRunningGames, type RunningGame } from '../../lib/games'
import { Button, Card, useConfirm } from '../../ui'
import { formatPin } from '../game/joinUrl'
import styles from './Library.module.css'

const timeFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'short', timeStyle: 'short' })

function phaseText(g: RunningGame) {
  if (g.status === 'lobby') return 'Lobby'
  return `Frage ${g.currentIndex + 1} von ${g.questionCount}`
}

/** Laufende Spiele – zurück zur Beamer-Ansicht, z. B. nach versehentlich geschlossenem Tab. */
export function RunningGames() {
  const { confirm, dialog } = useConfirm()
  const navigate = useNavigate()
  const [games, setGames] = useState<RunningGame[]>([])
  const [error, setError] = useState<string | null>(null)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    listRunningGames().then(
      (list) => active && setGames(list),
      (e: unknown) => active && setError(e instanceof Error ? e.message : String(e)),
    )
    return () => {
      active = false
    }
  }, [reload])

  async function onEnd(g: RunningGame) {
    const ok = await confirm({
      title: `Spiel „${g.quizTitle}“ beenden?`,
      message: `PIN ${formatPin(g.pin)}. Die Handys sehen danach „Das Quiz ist beendet“.`,
      confirmLabel: 'Beenden',
      danger: true,
    })
    if (!ok) return
    try {
      await endGame(g.id)
      setReload((n) => n + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  if (games.length === 0 && !error) return null
  return (
    <Card tone="green-soft" className={page.stack}>
      <h2>Laufende Spiele</h2>
      {error && (
        <p role="alert" className={styles.errors}>
          {error}
        </p>
      )}
      <ul className={styles.running}>
        {games.map((g) => (
          <li key={g.id}>
            <span>
              <strong>{g.quizTitle}</strong>
              <span className={styles.meta}>
                PIN {formatPin(g.pin)} · {phaseText(g)} · gestartet{' '}
                {timeFormat.format(new Date(g.createdAt))}
              </span>
            </span>
            <span className={styles.actions}>
              <Button size="sm" onClick={() => navigate(`/host/game/${g.id}`)}>
                Zum Beamer
              </Button>
              <Button tone="paper" size="sm" onClick={() => void onEnd(g)}>
                Beenden
              </Button>
            </span>
          </li>
        ))}
      </ul>
      {dialog}
    </Card>
  )
}
