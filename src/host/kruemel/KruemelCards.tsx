import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import page from '../../app/Page.module.css'
import { formatCardCode } from '../../core/kruemel'
import { newCard, syncStudents, type KruemelStudent } from '../../lib/kruemel'
import { Button, Card, Loading, useConfirm } from '../../ui'
import styles from './Kruemel.module.css'

type Api = {
  syncStudents(courseListId: string): Promise<KruemelStudent[]>
  newCard(studentId: string): Promise<string>
}

const defaultApi: Api = { syncStudents, newCard }

const devicesText = (n: number) =>
  n === 0 ? 'nicht angemeldet' : n === 1 ? 'auf 1 Gerät angemeldet' : `auf ${n} Geräten angemeldet`

/**
 * Lernkrümel-Karten einer Kursliste (KRUEMEL.md 3): Kinder werden aus der gespeicherten Liste
 * übernommen, fehlende Karten erzeugt. Anzeigen erst auf Wunsch bzw. wenn es schon Karten gibt.
 */
export function KruemelCards({
  courseListId,
  hasCards,
  api = defaultApi,
}: {
  courseListId: string
  /** Gibt es schon Karten? Dann direkt laden. */
  hasCards: boolean
  api?: Api
}) {
  const [students, setStudents] = useState<KruemelStudent[] | null>(null)
  const [open, setOpen] = useState(hasCards)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const { confirm, dialog } = useConfirm()

  useEffect(() => {
    if (!open) return
    let active = true
    api.syncStudents(courseListId).then(
      (list) => active && setStudents(list),
      (e: unknown) => active && setError(e instanceof Error ? e.message : String(e)),
    )
    return () => {
      active = false
    }
  }, [api, courseListId, open])

  async function onNewCard(s: KruemelStudent) {
    const ok = await confirm({
      title: `Neue Karte für „${s.name}“?`,
      message: `Die alte Karte gilt dann nicht mehr und ${s.name} wird auf allen Geräten abgemeldet.`,
      confirmLabel: 'Neue Karte',
    })
    if (!ok) return
    setBusyId(s.id)
    setError(null)
    try {
      const code = await api.newCard(s.id)
      setStudents(
        (list) =>
          list?.map((x) =>
            x.id === s.id
              ? { ...x, cardCode: code, cardIssuedAt: new Date().toISOString(), devices: 0 }
              : x,
          ) ?? null,
      )
      setNotice(`${s.name} hat eine neue Karte (${formatCardCode(code)}). Bitte neu drucken.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Die neue Karte konnte nicht erstellt werden.')
    } finally {
      setBusyId(null)
    }
  }

  const printLink = (studentId?: string) =>
    `/host/karten/${courseListId}${studentId ? `?kind=${studentId}` : ''}`

  return (
    <Card className={page.stack}>
      <h2>Lernkrümel-Karten (Hausaufgaben)</h2>
      <p className={page.muted}>
        Jedes Kind bekommt eine Karte mit QR-Code. Einmal scannen – gilt das ganze Schuljahr. Die
        Karten gehören zur <strong>gespeicherten</strong> Liste: Erst speichern, dann drucken.
      </p>
      {!open && (
        <Button className={page.start} onClick={() => setOpen(true)}>
          Karten anzeigen
        </Button>
      )}
      {error && (
        <p role="alert" className={styles.notice}>
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className={styles.notice}>
          {notice}
        </p>
      )}
      {open && students === null && !error && <Loading label="Lade Karten …" shape="rows" />}
      {students && (
        <>
          <Link to={printLink()} className={page.start}>
            Alle Karten drucken
          </Link>
          <div className={styles.scroll}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Code</th>
                  <th>Anmeldung</th>
                  <th>
                    <span className="visually-hidden">Aktionen</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.id} className={s.active ? undefined : styles.inactive}>
                    <td>
                      {s.name}
                      {!s.active && ' (nicht mehr in der Liste)'}
                    </td>
                    <td className={styles.code}>{formatCardCode(s.cardCode)}</td>
                    <td>{s.active ? devicesText(s.devices) : 'gesperrt'}</td>
                    <td>
                      {s.active && (
                        <div className={styles.rowActions}>
                          <Link to={printLink(s.id)}>Drucken</Link>
                          <Button
                            tone="paper"
                            size="sm"
                            disabled={busyId === s.id}
                            onClick={() => void onNewCard(s)}
                          >
                            Neue Karte
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {dialog}
    </Card>
  )
}
