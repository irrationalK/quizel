import { useNotice } from '../../ui/useNotice'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import page from '../../app/Page.module.css'
import { resolveSettings } from '../../core/settings'
import { deleteGame, listGames, type PastGame } from '../../lib/gameResults'
import { Button, Card, Loading, Sticker, Toast, useConfirm } from '../../ui'
import styles from '../library/Library.module.css'

const dateTimeFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' })
const dateFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium' })

type Api = {
  listGames(): Promise<PastGame[]>
  deleteGame(id: string): Promise<void>
}

const defaultApi: Api = { listGames, deleteGame }

/** Auswertungen der Spiele (#/host/games): Auswertung, Export, Löschen */
export function GamesPage({ api = defaultApi }: { api?: Api }) {
  const { confirm, dialog } = useConfirm()
  const navigate = useNavigate()
  const [games, setGames] = useState<PastGame[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useNotice()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    api.listGames().then(
      (list) => active && setGames(list),
      (e: unknown) =>
        active &&
        setError(e instanceof Error ? e.message : 'Die Spiele konnten nicht geladen werden.'),
    )
    return () => {
      active = false
    }
  }, [api, reload])

  async function onDelete(g: PastGame) {
    const ok = await confirm({
      title: `Spiel „${g.quizTitle}“ löschen?`,
      message: `Das Spiel vom ${dateTimeFormat.format(new Date(g.createdAt))} wird mit allen Antworten gelöscht. Das lässt sich nicht rückgängig machen.`,
      confirmLabel: 'Löschen',
      danger: true,
    })
    if (!ok) return
    setBusyId(g.id)
    try {
      await api.deleteGame(g.id)
      setNotice(`Das Spiel „${g.quizTitle}“ wurde gelöscht.`)
      setReload((n) => n + 1)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Löschen fehlgeschlagen.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className={page.wide}>
      <h1>Auswertungen</h1>
      <p className={page.muted}>
        Spiele werden 14 Tage nach dem Start automatisch gelöscht – lade die Auswertung bei Bedarf
        vorher als CSV herunter.
      </p>
      {error && (
        <div role="alert" className={styles.errors}>
          {error}
        </div>
      )}
      <Toast>{notice}</Toast>
      {games === null && !error && <Loading label="Lade Spiele …" shape="tiles" />}
      {games?.length === 0 && <p className={page.muted}>Noch keine Spiele.</p>}
      {games !== null && (
        <ul className={`${styles.list} fade-in`}>
          {games.map((g) => {
            const settings = resolveSettings(g.settings)
            const running = g.status !== 'finished'
            return (
              <li key={g.id}>
                <Card className={styles.quiz}>
                  <h3>{g.quizTitle}</h3>
                  <p className={styles.meta}>
                    {dateTimeFormat.format(new Date(g.createdAt))} ·{' '}
                    {g.mode === 'team' ? 'Teamspiel' : 'Einzelspiel'} · {g.players}{' '}
                    {g.players === 1 ? 'Person' : 'Personen'} · {g.questionCount}{' '}
                    {g.questionCount === 1 ? 'Frage' : 'Fragen'}
                  </p>
                  <p className={styles.meta}>
                    wird am {dateFormat.format(new Date(g.expiresAt))} gelöscht
                  </p>
                  <div className={styles.tags}>
                    {running && (
                      <Sticker tone="green-soft" rotate={-2}>
                        läuft noch
                      </Sticker>
                    )}
                    {settings.anonymity !== 'off' && (
                      <Sticker tone="blue-soft" rotate={2}>
                        anonym
                      </Sticker>
                    )}
                    {!settings.scoring && (
                      <Sticker tone="sand" rotate={-1}>
                        ohne Punkte
                      </Sticker>
                    )}
                  </div>
                  <div className={styles.actions}>
                    <Button onClick={() => navigate(`/host/game/${g.id}/results`)}>
                      Auswertung
                    </Button>
                    {running && (
                      <Button tone="paper" size="sm" onClick={() => navigate(`/host/game/${g.id}`)}>
                        Zum Beamer
                      </Button>
                    )}
                    <Button
                      tone="red-soft"
                      size="sm"
                      disabled={busyId === g.id}
                      onClick={() => void onDelete(g)}
                    >
                      Löschen
                    </Button>
                  </div>
                </Card>
              </li>
            )
          })}
        </ul>
      )}
      {dialog}
    </div>
  )
}
