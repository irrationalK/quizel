import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import page from '../../app/Page.module.css'
import { deleteGame, loadGameResults, type GameResultData } from '../../lib/gameResults'
import { Loading, useConfirm } from '../../ui'
import { usePageTitle } from '../../ui/pageTitle'
import { ResultsView } from './ResultsView'

/** Auswertung nach dem Spiel (#/host/game/:id/results) */
export function ResultsPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [data, setData] = useState<GameResultData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const { confirm, dialog } = useConfirm()
  const [busy, setBusy] = useState(false)
  usePageTitle(data && `Auswertung: ${data.game.quizTitle}`)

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
    const ok = await confirm({
      title: `Spiel „${data.game.quizTitle}“ löschen?`,
      message:
        'Alle Antworten werden gelöscht. Lade vorher bei Bedarf die CSV-Dateien herunter. Das lässt sich nicht rückgängig machen.',
      confirmLabel: 'Löschen',
      danger: true,
    })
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
        <Link to="/host/games">← Auswertungen</Link>
      </div>
    )
  }
  if (!data) return <Loading label="Lade Auswertung …" />
  return (
    <>
      {dialog}
      {error && <p role="alert">{error}</p>}
      <ResultsView data={data} busy={busy} onDelete={() => void onDelete()} />
    </>
  )
}
