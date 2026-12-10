import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import page from '../../app/Page.module.css'
import { deleteGame, loadGameResults, type GameResultData } from '../../lib/gameResults'
import { ResultsView } from './ResultsView'

/** Auswertung nach dem Spiel (#/host/game/:id/results) */
export function ResultsPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [data, setData] = useState<GameResultData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    loadGameResults(id).then(
      (d) => active && setData(d),
      (e: unknown) =>
        active &&
        setError(e instanceof Error ? e.message : 'Die Auswertung konnte nicht geladen werden.'),
    )
    return () => {
      active = false
    }
  }, [id])

  async function onDelete() {
    if (!data) return
    const ok = window.confirm(
      `Spiel „${data.game.quizTitle}“ mit allen Antworten löschen? Lade vorher bei Bedarf die CSV-Dateien herunter. Das lässt sich nicht rückgängig machen.`,
    )
    if (!ok) return
    setBusy(true)
    try {
      await deleteGame(data.game.id)
      navigate('/host/games')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Löschen fehlgeschlagen.')
      setBusy(false)
    }
  }

  if (error && !data) {
    return (
      <div className={page.narrow}>
        <p role="alert">{error}</p>
        <Link to="/host/games">Zu den vergangenen Spielen</Link>
      </div>
    )
  }
  if (!data) return <p className={page.muted}>Lade Auswertung …</p>
  return (
    <>
      {error && <p role="alert">{error}</p>}
      <ResultsView data={data} busy={busy} onDelete={() => void onDelete()} />
    </>
  )
}
