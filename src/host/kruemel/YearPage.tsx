import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import page from '../../app/Page.module.css'
import { toCsv } from '../../core/csv'
import {
  scorePercent,
  STATUS_LABEL,
  yearOverview,
  yearRows,
  type YearCell,
} from '../../core/kruemel'
import { getCourseYear, type CourseYear } from '../../lib/kruemel'
import { Button, Card } from '../../ui'
import { downloadFile, slugify } from '../library/download'
import lib from '../library/Library.module.css'
import styles from './Kruemel.module.css'

type Api = { getCourseYear(courseListId: string): Promise<CourseYear> }
const defaultApi: Api = { getCourseYear: (id) => getCourseYear(id) }

const dateFormat = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit' })

function cellLabel(c: YearCell): string {
  const text = STATUS_LABEL[c.status].text
  return c.score === null ? text : `${text}, ${scorePercent(c.score)} %`
}

/** Jahresübersicht eines Kurses (#/host/hausaufgaben/kurs/:courseListId), KRUEMEL.md 8 */
export function YearPage({ api = defaultApi, now }: { api?: Api; now?: Date }) {
  const { courseListId = '' } = useParams()
  const [at] = useState(() => now ?? new Date())
  const [year, setYear] = useState<CourseYear | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    api.getCourseYear(courseListId).then(
      (y) => active && setYear(y),
      (e: unknown) => active && setError(e instanceof Error ? e.message : String(e)),
    )
    return () => {
      active = false
    }
  }, [api, courseListId])

  const rows = useMemo(
    () => (year ? yearOverview(year.assignments, year.students, year.progress, at) : []),
    [year, at],
  )

  function download() {
    if (!year) return
    downloadFile(
      `jahresuebersicht-${slugify(year.courseName)}.csv`,
      toCsv(yearRows(year.assignments, rows)),
      'text/csv',
    )
  }

  return (
    <div className={page.wide}>
      <Link to="/host/hausaufgaben">← Hausaufgaben</Link>
      {error && (
        <div role="alert" className={lib.errors}>
          {error}
        </div>
      )}
      {!year && !error && <p className={page.muted}>Lade Jahresübersicht …</p>}
      {year && (
        <>
          <Card className={page.stack}>
            <h1>Jahresübersicht {year.courseName}</h1>
            <p className={page.muted}>
              {year.assignments.length}{' '}
              {year.assignments.length === 1
                ? 'freigegebene Hausaufgabe'
                : 'freigegebene Hausaufgaben'}{' '}
              · {rows.length} {rows.length === 1 ? 'Kind' : 'Kinder'}
            </p>
            {year.assignments.length > 0 && (
              <div className={lib.actions}>
                <Button size="sm" onClick={download}>
                  CSV herunterladen
                </Button>
              </div>
            )}
          </Card>

          {year.assignments.length === 0 ? (
            <p className={page.muted}>In diesem Kurs ist noch keine Hausaufgabe freigegeben.</p>
          ) : rows.length === 0 ? (
            <p className={page.muted}>
              In diesem Kurs sind noch keine Kinder für Lernkrümel angelegt (Kursliste →
              Lernkrümel-Karten).
            </p>
          ) : (
            <div className={styles.scroll}>
              <table className={`${styles.table} ${styles.year}`}>
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col" className={styles.cell} title="erledigt (rechtzeitig)">
                      ✓
                    </th>
                    <th scope="col" className={styles.cell} title="verspätet erledigt">
                      ⏰
                    </th>
                    <th scope="col" className={styles.cell} title="Frist vorbei, nicht erledigt">
                      fehlt
                    </th>
                    <th scope="col" className={styles.cell}>
                      ⌀
                    </th>
                    {year.assignments.map((a) => (
                      <th key={a.id} scope="col" className={styles.yearHead}>
                        <Link to={`/host/hausaufgaben/${a.id}`}>{a.title}</Link>
                        <span className={styles.yearDate}>
                          bis {dateFormat.format(new Date(a.dueAt))}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr
                      key={r.student.id}
                      className={r.student.active ? undefined : styles.inactive}
                    >
                      <th scope="row">
                        {r.student.name}
                        {!r.student.active && ' (nicht mehr in der Liste)'}
                      </th>
                      <td className={styles.cell}>{r.done}</td>
                      <td className={styles.cell}>{r.late}</td>
                      <td className={styles.cell}>{r.missing}</td>
                      <td className={styles.cell}>
                        {r.average === null ? '–' : `${scorePercent(r.average)} %`}
                      </td>
                      {r.cells.map((c, i) => (
                        <td
                          key={year.assignments[i].id}
                          className={`${styles.cell} ${styles.yearCell} ${styles[c.status]}`}
                          title={cellLabel(c)}
                          aria-label={cellLabel(c)}
                        >
                          <span aria-hidden="true">{STATUS_LABEL[c.status].symbol}</span>
                          {c.score !== null && ` ${scorePercent(c.score)} %`}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className={styles.legend}>
            ✓ erledigt · ⏰ verspätet erledigt · … angefangen bzw. unvollständig · – nicht
            bearbeitet. ⌀ über Hausaufgaben mit abgelaufener Frist und bereits erledigte; nicht
            bearbeitete zählen 0, laufende Hausaufgaben erst nach der Frist.
          </p>
        </>
      )}
    </div>
  )
}
