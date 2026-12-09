import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import page from '../../app/Page.module.css'
import { resolveSettings, type GameSettings } from '../../core/settings'
import { createHostBackend } from '../../lib/gameBackend'
import { getQuiz, type StoredQuiz } from '../../lib/quizzes'
import { Button, Card } from '../../ui'
import { SettingsForm } from './SettingsForm'
import styles from './Setup.module.css'

/** Spiel einrichten (#/host/quiz/:id/start) – Einzelmodus. */
export function GameSetupPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const backend = useMemo(() => createHostBackend(), [])
  const [quiz, setQuiz] = useState<StoredQuiz | null>(null)
  const [settings, setSettings] = useState<GameSettings | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    getQuiz(id).then(
      (q) => {
        if (!active) return
        setQuiz(q)
        setSettings(resolveSettings(q.settings))
      },
      (e: unknown) => active && setError(e instanceof Error ? e.message : String(e)),
    )
    return () => {
      active = false
    }
  }, [id])

  async function start() {
    if (!quiz || !settings) return
    setBusy(true)
    setError(null)
    try {
      const { gameId } = await backend.createGame(quiz.id, resolveSettings(settings))
      navigate(`/host/game/${gameId}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Das Spiel konnte nicht erstellt werden.')
      setBusy(false)
    }
  }

  return (
    <div className={page.narrow} style={{ maxWidth: 640 }}>
      <Link to="/host">← Bibliothek</Link>
      {error && (
        <div role="alert" className={styles.error}>
          {error}
        </div>
      )}
      {!quiz && !error && <p className={page.muted}>Lade Quiz …</p>}
      {quiz && settings && (
        <Card pop className={page.stack}>
          <div className={styles.header}>
            <h1>Spiel einrichten</h1>
            <p className={page.muted}>
              {quiz.title} · {quiz.questions.length}{' '}
              {quiz.questions.length === 1 ? 'Frage' : 'Fragen'} · Einzelmodus
            </p>
          </div>
          <SettingsForm value={settings} onChange={setSettings} disabled={busy} />
          <div className={styles.actions}>
            <Button tone="yellow" size="lg" disabled={busy} onClick={() => void start()}>
              {busy ? 'Spiel wird erstellt …' : 'Spiel erstellen'}
            </Button>
          </div>
          <p className={page.muted}>
            Danach erscheinen QR-Code und PIN. Das Spiel beginnt erst, wenn du „Start“ drückst.
          </p>
        </Card>
      )}
    </div>
  )
}
