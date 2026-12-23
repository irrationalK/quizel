import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import page from '../../app/Page.module.css'
import { Loading } from '../../ui'
import type { GameSettings } from '../../core/settings'
import type { GameSetup } from '../../core/teams'
import { createHostBackend } from '../../lib/gameBackend'
import { getQuiz, type StoredQuiz } from '../../lib/quizzes'
import { GameSetupForm } from './GameSetupForm'
import styles from './Setup.module.css'
import { libraryPath } from '../library/libraryPath'

/** Spiel einrichten (#/host/quiz/:id/start): Modus, Teams und Einstellungen. */
export function GameSetupPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const backend = useMemo(() => createHostBackend(), [])
  const [quiz, setQuiz] = useState<StoredQuiz | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    getQuiz(id).then(
      (q) => active && setQuiz(q),
      (e: unknown) => active && setError(e instanceof Error ? e.message : String(e)),
    )
    return () => {
      active = false
    }
  }, [id])

  async function start(settings: GameSettings, setup: GameSetup) {
    if (!quiz) return
    setBusy(true)
    setError(null)
    try {
      const { gameId } = await backend.createGame(quiz.id, settings, setup)
      navigate(`/host/game/${gameId}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Das Spiel konnte nicht erstellt werden.')
      setBusy(false)
    }
  }

  return (
    <div className={styles.page}>
      <Link to={libraryPath(quiz?.folderId)}>← Bibliothek</Link>
      {error && (
        <div role="alert" className={styles.error}>
          {error}
        </div>
      )}
      {!quiz && !error && <Loading label="Lade Quiz …" />}
      {quiz && (
        <>
          <div className={styles.header}>
            <h1>Spiel einrichten</h1>
            <p className={page.muted}>
              {quiz.title} · {quiz.questions.length}{' '}
              {quiz.questions.length === 1 ? 'Frage' : 'Fragen'}
            </p>
          </div>
          <GameSetupForm
            initialSettings={quiz.settings}
            questions={quiz.questions}
            busy={busy}
            submitLabel={busy ? 'Spiel wird erstellt …' : 'Spiel erstellen'}
            onSubmit={(s, setup) => void start(s, setup)}
            note="Danach erscheinen QR-Code und PIN. Das Spiel beginnt erst mit „Start“."
          />
        </>
      )}
    </div>
  )
}
