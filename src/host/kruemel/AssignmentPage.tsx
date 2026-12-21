import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import page from '../../app/Page.module.css'
import { toCsv } from '../../core/csv'
import {
  assignmentStats,
  assignmentStudentRows,
  assignmentSummaryRows,
  overviewStats,
  scorePercent,
  type QuestionCell,
} from '../../core/kruemel'
import { deleteAssignment, getAssignment, type AssignmentDetail } from '../../lib/kruemel'
import { getLogicFor } from '../../questions/logicRegistry'
import { Button, Card, useConfirm } from '../../ui'
import { downloadFile, slugify } from '../library/download'
import lib from '../library/Library.module.css'
import { QuestionCard, TagCard } from './AssignmentStats'
import { dateTimeFormat } from './format'
import styles from './Kruemel.module.css'
import { StatusBadge } from './StatusBadge'

type Api = {
  getAssignment(id: string): Promise<AssignmentDetail>
  deleteAssignment(id: string): Promise<void>
}
const defaultApi: Api = { getAssignment: (id) => getAssignment(id), deleteAssignment }

type Kind = { scored: boolean; hasAnswer: boolean }

function cellText(cell: QuestionCell, kind: Kind): { text: string; label: string } {
  if (!kind.hasAnswer) return { text: '·', label: 'Infofolie' }
  const scored = kind.scored
  if (cell.kind === 'none') return { text: '–', label: 'nicht bearbeitet' }
  const tries = cell.attempts === 2 ? ' (2)' : ''
  if (!scored) return { text: '✓', label: 'beantwortet' }
  if (cell.kind === 'open') return { text: `…${tries}`, label: '1. Versuch falsch, noch offen' }
  const best = cell.best ?? 0
  if (best >= 1) return { text: `✓${tries}`, label: `richtig${tries ? ' im 2. Versuch' : ''}` }
  if (best > 0) return { text: `½${tries}`, label: `teilweise richtig (${scorePercent(best)} %)` }
  return { text: `✗${tries}`, label: 'falsch' }
}

/** Übersicht einer Hausaufgabe (#/host/hausaufgaben/:id): Status und Ergebnis je Kind. */
export function AssignmentPage({ api = defaultApi }: { api?: Api }) {
  const { confirm, dialog } = useConfirm()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [detail, setDetail] = useState<AssignmentDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    api.getAssignment(id).then(
      (d) => active && setDetail(d),
      (e: unknown) => active && setError(e instanceof Error ? e.message : String(e)),
    )
    return () => {
      active = false
    }
  }, [api, id])

  const stats = useMemo(() => (detail ? overviewStats(detail.rows) : null), [detail])
  const questionStats = useMemo(
    () =>
      detail
        ? assignmentStats({
            questions: detail.questions,
            students: detail.rows.map((r) => r.student),
            attempts: detail.attempts,
            logicFor: getLogicFor,
          })
        : null,
    [detail],
  )

  function download(kind: 'uebersicht' | 'kinder') {
    if (!detail || !questionStats) return
    const rows =
      kind === 'uebersicht'
        ? assignmentSummaryRows(questionStats)
        : assignmentStudentRows(
            detail.questions.map((q) => q.type),
            detail.rows,
          )
    const base = `${slugify(detail.title)}-${slugify(detail.courseName)}`
    downloadFile(`${base}-${kind}.csv`, toCsv(rows), 'text/csv')
  }
  const kinds = useMemo(
    () =>
      detail?.questions.map((q): Kind => {
        try {
          const logic = getLogicFor(q)
          return { scored: logic.scored, hasAnswer: logic.hasAnswer }
        } catch {
          return { scored: true, hasAnswer: true }
        }
      }) ?? [],
    [detail],
  )

  async function onDelete() {
    if (!detail) return
    const ok = await confirm({
      title: `Hausaufgabe „${detail.title}“ löschen?`,
      message: `Alle Ergebnisse von ${detail.courseName} werden gelöscht. Das lässt sich nicht rückgängig machen.`,
      confirmLabel: 'Löschen',
      danger: true,
    })
    if (!ok) return
    setBusy(true)
    try {
      await api.deleteAssignment(detail.id)
      navigate('/host/hausaufgaben')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Löschen fehlgeschlagen.')
      setBusy(false)
    }
  }

  return (
    <div className={page.wide}>
      <Link to="/host/hausaufgaben">← Hausaufgaben</Link>
      {error && (
        <div role="alert" className={lib.errors}>
          {error}
        </div>
      )}
      {!detail && !error && <p className={page.muted}>Lade Hausaufgabe …</p>}
      {detail && stats && (
        <>
          <Card className={page.stack}>
            <h1>{detail.title}</h1>
            <p>
              <Link to={`/host/hausaufgaben/kurs/${detail.courseListId}`}>{detail.courseName}</Link>{' '}
              · Freigabe {dateTimeFormat.format(new Date(detail.releaseAt))} · Frist{' '}
              {dateTimeFormat.format(new Date(detail.dueAt))}
            </p>
            {detail.note && <p className={page.muted}>Hinweis: {detail.note}</p>}
            <p>
              <strong>
                {stats.finished} / {stats.total} erledigt
              </strong>
              {' · '}
              {stats.started} angefangen
              {stats.averageScore !== null && ` · ⌀ ${scorePercent(stats.averageScore)} %`}
            </p>
            <div className={lib.actions}>
              <Button size="sm" onClick={() => download('kinder')}>
                CSV je Kind
              </Button>
              <Button tone="paper" size="sm" onClick={() => download('uebersicht')}>
                CSV Übersicht
              </Button>
              <Button
                tone="paper"
                size="sm"
                onClick={() => navigate(`/host/hausaufgaben/${detail.id}/bearbeiten`)}
              >
                Bearbeiten
              </Button>
              <Button tone="red-soft" size="sm" disabled={busy} onClick={() => void onDelete()}>
                Löschen
              </Button>
            </div>
          </Card>

          {detail.rows.length === 0 ? (
            <p className={page.muted}>
              In diesem Kurs sind noch keine Kinder für Lernkrümel angelegt (Kursliste →
              Lernkrümel-Karten).
            </p>
          ) : (
            <div className={styles.scroll}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Status</th>
                    <th>Ergebnis</th>
                    <th>Abschluss</th>
                    {detail.questions.map((q, i) => (
                      <th key={q.id + i} className={styles.cell} title={q.prompt}>
                        {i + 1}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {detail.rows.map((r) => (
                    <tr
                      key={r.student.id}
                      className={r.student.active ? undefined : styles.inactive}
                    >
                      <td>
                        {r.student.name}
                        {!r.student.active && ' (nicht mehr in der Liste)'}
                      </td>
                      <td>
                        <StatusBadge status={r.status} />
                      </td>
                      <td>{r.score === null ? '–' : `${scorePercent(r.score)} %`}</td>
                      <td>{r.finishedAt ? dateTimeFormat.format(new Date(r.finishedAt)) : '–'}</td>
                      {r.cells.map((c, i) => {
                        const { text, label } = cellText(
                          c,
                          kinds[i] ?? { scored: true, hasAnswer: true },
                        )
                        return (
                          <td key={i} className={styles.cell} title={label} aria-label={label}>
                            {text}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className={styles.legend}>
            ✓ richtig · ½ teilweise · ✗ falsch · … 1. Versuch falsch, noch offen · – nicht
            bearbeitet · (2) im 2. Versuch · · Infofolie. Das Ergebnis ist der Durchschnitt der
            besten Versuche (ohne Umfragen und Infofolien); nicht bearbeitete Fragen zählen 0.
          </p>

          {questionStats && detail.rows.length > 0 && (
            <>
              <TagCard stats={questionStats} />
              <section className={page.stack} aria-label="Fragen">
                <h2>Fragen</h2>
                {questionStats.questions.map((s) => (
                  <QuestionCard key={s.index} stats={s} />
                ))}
              </section>
            </>
          )}
        </>
      )}
      {dialog}
    </div>
  )
}
