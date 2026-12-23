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
import { Button, Card, Loading } from '../../ui'
import { usePageTitle } from '../../ui/pageTitle'
import { downloadFile, slugify } from '../library/download'
import lib from '../library/Library.module.css'
import { DetailHead } from '../overview/DetailHead'
import overview from '../overview/Overview.module.css'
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

  usePageTitle(year && `Jahresübersicht ${year.courseName}`)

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
      {error && (
        <div role="alert" className={lib.errors}>
          {error}
        </div>
      )}
      {!year && error && <Link to="/host/hausaufgaben">← Hausaufgaben</Link>}
      {!year && !error && <Loading label="Lade Jahresübersicht …" />}
      {year && (
        <>
          <DetailHead
            back={{ to: '/host/hausaufgaben', label: 'Hausaufgaben' }}
            title={`Jahresübersicht ${year.courseName}`}
            meta={`${year.assignments.length} ${
              year.assignments.length === 1
                ? 'freigegebene Hausaufgabe'
                : 'freigegebene Hausaufgaben'
            } · ${rows.length} ${rows.length === 1 ? 'Kind' : 'Kinder'}`}
            actions={
              year.assignments.length > 0 && (
                <Button tone="paper" onClick={download}>
                  CSV herunterladen
                </Button>
              )
            }
          />

          {year.assignments.length === 0 ? (
            <p className={page.muted}>In diesem Kurs ist noch keine Hausaufgabe freigegeben.</p>
          ) : rows.length === 0 ? (
            <p className={page.muted}>
              In diesem Kurs sind noch keine Kinder für Lernkrümel angelegt (Kursliste →
              Lernkrümel-Karten).
            </p>
          ) : (
            <Card className={overview.tableCard}>
              <div className={overview.tableWrap}>
                <table className={`${overview.table} ${styles.year}`}>
                  <thead>
                    <tr>
                      <th scope="col">Name</th>
                      <th scope="col" className={overview.mid} title="erledigt (rechtzeitig)">
                        ✓
                      </th>
                      <th scope="col" className={overview.mid} title="verspätet erledigt">
                        ⏰
                      </th>
                      <th scope="col" className={overview.mid} title="Frist vorbei, nicht erledigt">
                        fehlt
                      </th>
                      <th scope="col" className={overview.mid}>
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
                        className={r.student.active ? undefined : overview.inactive}
                      >
                        <th scope="row">
                          {r.student.name}
                          {!r.student.active && ' (nicht mehr in der Liste)'}
                        </th>
                        <td className={overview.mid}>{r.done}</td>
                        <td className={overview.mid}>{r.late}</td>
                        <td className={overview.mid}>{r.missing}</td>
                        <td className={overview.mid}>
                          {r.average === null ? '–' : `${scorePercent(r.average)} %`}
                        </td>
                        {r.cells.map((c, i) => (
                          <td
                            key={year.assignments[i].id}
                            className={`${overview.mid} ${styles.yearCell} ${styles[c.status]}`}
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
              <p className={overview.small}>
                ✓ erledigt · ⏰ verspätet erledigt · … angefangen bzw. unvollständig · – nicht
                bearbeitet. ⌀ über Hausaufgaben mit abgelaufener Frist und bereits erledigte; nicht
                bearbeitete zählen 0, laufende Hausaufgaben erst nach der Frist.
              </p>
            </Card>
          )}
        </>
      )}
    </div>
  )
}
