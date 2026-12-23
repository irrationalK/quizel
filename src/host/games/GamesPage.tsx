import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import page from '../../app/Page.module.css'
import { resolveSettings } from '../../core/settings'
import { deletionNote, timeLeft } from '../../core/timeLeft'
import { deleteGame, listGames, type PastGame } from '../../lib/gameResults'
import { Button, Loading, Sticker, Toast, useConfirm } from '../../ui'
import { useNotice } from '../../ui/useNotice'
import lib from '../library/Library.module.css'
import { dateTimeFormat } from '../overview/format'
import overview from '../overview/Overview.module.css'
import { OverviewList, OverviewRow } from '../overview/OverviewRow'

type Api = {
  listGames(): Promise<PastGame[]>
  deleteGame(id: string): Promise<void>
}

const defaultApi: Api = { listGames, deleteGame }

/** Auswertungen der Spiele (#/host/games): eine Zeile je Spiel, führt zur Auswertung */
export function GamesPage({ api = defaultApi, now }: { api?: Api; now?: Date }) {
  const { confirm, dialog } = useConfirm()
  const navigate = useNavigate()
  const [at] = useState(() => now ?? new Date())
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

  function row(g: PastGame) {
    const settings = resolveSettings(g.settings)
    const running = g.status !== 'finished'
    const results = `/host/game/${g.id}/results`
    const stickers = running || settings.anonymity !== 'off' || !settings.scoring
    return (
      <OverviewRow
        key={g.id}
        to={results}
        title={g.quizTitle}
        meta={
          <>
            {dateTimeFormat.format(new Date(g.createdAt))} ·{' '}
            {g.mode === 'team' ? 'Teamspiel' : 'Einzelspiel'} · {g.players}{' '}
            {g.players === 1 ? 'Person' : 'Personen'} · {g.questionCount}{' '}
            {g.questionCount === 1 ? 'Frage' : 'Fragen'}
          </>
        }
        middle={
          stickers && (
            <span className={overview.rowTags}>
              {running && (
                <>
                  <Sticker tone="green-soft" rotate={-2}>
                    läuft noch
                  </Sticker>
                  <Button tone="paper" size="sm" onClick={() => navigate(`/host/game/${g.id}`)}>
                    Zum Beamer
                  </Button>
                </>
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
            </span>
          )
        }
        aside={<span title={deletionNote(g.expiresAt, at)}>{timeLeft(g.expiresAt, at)}</span>}
        menu={[
          { label: 'Auswertung öffnen', onSelect: () => navigate(results) },
          {
            label: 'Löschen',
            tone: 'danger',
            disabled: busyId === g.id,
            onSelect: () => void onDelete(g),
          },
        ]}
      />
    )
  }

  return (
    <div className={page.wide}>
      <div className={overview.pageHead}>
        <h1>Auswertungen</h1>
      </div>
      <p className={overview.intro}>
        Spiele werden 14 Tage nach dem Start automatisch gelöscht. Lade die Auswertung bei Bedarf
        vorher als CSV herunter.
      </p>
      {error && (
        <div role="alert" className={lib.errors}>
          {error}
        </div>
      )}
      <Toast>{notice}</Toast>
      {games === null && !error && <Loading label="Lade Spiele …" shape="rows" />}
      {games?.length === 0 && <p className={page.muted}>Noch keine Spiele.</p>}
      {games !== null && games.length > 0 && (
        <div className="fade-in">
          <OverviewList>{games.map(row)}</OverviewList>
        </div>
      )}
      {dialog}
    </div>
  )
}
