import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import page from '../../app/Page.module.css'
import { assignmentPhase, scorePercent, type AssignmentPhase } from '../../core/kruemel'
import { listAssignments, type AssignmentSummary } from '../../lib/kruemel'
import { Button, Card } from '../../ui'
import lib from '../library/Library.module.css'
import setup from '../setup/Setup.module.css'
import { dateTimeFormat } from './format'
import styles from './Kruemel.module.css'

const GROUPS: { phase: AssignmentPhase; title: string }[] = [
  { phase: 'running', title: 'Läuft' },
  { phase: 'planned', title: 'Geplant' },
  { phase: 'over', title: 'Abgelaufen' },
]

type Api = { listAssignments(): Promise<AssignmentSummary[]> }
const defaultApi: Api = { listAssignments }

/** Alle Hausaufgaben (#/host/hausaufgaben), gruppiert nach geplant / läuft / abgelaufen. */
export function AssignmentsPage({ api = defaultApi, now }: { api?: Api; now?: Date }) {
  const navigate = useNavigate()
  const [at] = useState(() => now ?? new Date())
  const [list, setList] = useState<AssignmentSummary[] | null>(null)
  const [course, setCourse] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    api.listAssignments().then(
      (l) => active && setList(l),
      (e: unknown) => active && setError(e instanceof Error ? e.message : String(e)),
    )
    return () => {
      active = false
    }
  }, [api])

  const courses = useMemo(
    () =>
      [...new Map((list ?? []).map((a) => [a.courseListId, a.courseName])).entries()].sort((a, b) =>
        a[1].localeCompare(b[1], 'de'),
      ),
    [list],
  )
  // Jahresübersicht des gewählten (bzw. einzigen) Kurses
  const yearCourse = course
    ? courses.find(([cid]) => cid === course)
    : courses.length === 1
      ? courses[0]
      : undefined
  const shown = (list ?? []).filter((a) => !course || a.courseListId === course)

  return (
    <div className={page.wide}>
      <div className={lib.toolbar}>
        <h1>Hausaufgaben</h1>
        <Link to="/host" className={lib.toolbarLink}>
          Zur Bibliothek
        </Link>
      </div>
      <p className={page.muted}>
        Hausaufgaben gibst du in der Bibliothek bei einem Quiz auf („Als Hausaufgabe“). Die Kinder
        melden sich mit ihrer Lernkrümel-Karte an (Kurs- und Team-Listen → Kursliste →
        Lernkrümel-Karten).
      </p>
      {error && (
        <div role="alert" className={lib.errors}>
          {error}
        </div>
      )}
      {list === null && !error && <p className={page.muted}>Lade Hausaufgaben …</p>}
      {list?.length === 0 && <p className={page.muted}>Noch keine Hausaufgaben.</p>}
      {courses.length > 1 && (
        <label className={setup.selectField} style={{ maxWidth: 320 }}>
          <span className={setup.selectLabel}>Kurs</span>
          <select
            className={setup.select}
            value={course}
            onChange={(e) => setCourse(e.target.value)}
          >
            <option value="">Alle Kurse</option>
            {courses.map(([cid, name]) => (
              <option key={cid} value={cid}>
                {name}
              </option>
            ))}
          </select>
        </label>
      )}
      {yearCourse && (
        <p>
          <Link to={`/host/hausaufgaben/kurs/${yearCourse[0]}`}>
            Jahresübersicht {yearCourse[1]} →
          </Link>
        </p>
      )}
      <div className={styles.groups}>
        {GROUPS.map(({ phase, title }) => {
          const items = shown.filter((a) => assignmentPhase(a.releaseAt, a.dueAt, at) === phase)
          if (items.length === 0) return null
          return (
            <section key={phase} aria-label={title} className={page.stack}>
              <h2>{title}</h2>
              <ul className={lib.list}>
                {items.map((a) => (
                  <li key={a.id}>
                    <Card className={lib.quiz}>
                      <h3>{a.title}</h3>
                      <p className={lib.meta}>
                        {a.courseName} · {a.questionCount}{' '}
                        {a.questionCount === 1 ? 'Frage' : 'Fragen'}
                      </p>
                      <p className={lib.meta}>
                        Freigabe {dateTimeFormat.format(new Date(a.releaseAt))}
                        <br />
                        Frist {dateTimeFormat.format(new Date(a.dueAt))}
                      </p>
                      {phase !== 'planned' && (
                        <p className={lib.meta}>
                          <strong>
                            {a.finished} / {a.students} erledigt
                          </strong>
                          {a.late > 0 && ` (davon ${a.late} verspätet)`}
                          {a.averageScore !== null && ` · ⌀ ${scorePercent(a.averageScore)} %`}
                        </p>
                      )}
                      <div className={lib.actions}>
                        <Button onClick={() => navigate(`/host/hausaufgaben/${a.id}`)}>
                          Übersicht
                        </Button>
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
    </div>
  )
}
