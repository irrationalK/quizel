import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import page from '../../app/Page.module.css'
import { assignmentPhase, scorePercent, type AssignmentPhase } from '../../core/kruemel'
import { daysUntil, timeLeft } from '../../core/timeLeft'
import { deleteAssignment, listAssignments, type AssignmentSummary } from '../../lib/kruemel'
import { Loading, Toast, useConfirm } from '../../ui'
import { useNotice } from '../../ui/useNotice'
import lib from '../library/Library.module.css'
import { dateTimeFormat, dayFormat, timeFormat } from '../overview/format'
import overview from '../overview/Overview.module.css'
import { OverviewList, OverviewRow, Progress } from '../overview/OverviewRow'
import setup from '../setup/Setup.module.css'
import { deleteQuestion } from './deleteQuestion'

const GROUPS: { phase: AssignmentPhase; title: string }[] = [
  { phase: 'running', title: 'Läuft' },
  { phase: 'planned', title: 'Geplant' },
  { phase: 'over', title: 'Abgelaufen' },
]

type Api = {
  listAssignments(): Promise<AssignmentSummary[]>
  deleteAssignment(id: string): Promise<void>
}
const defaultApi: Api = { listAssignments, deleteAssignment }

/** Rechts in der Zeile: Frist (läuft: mit Restzeit), geplant auch die Freigabe */
function Dates({ a, phase, now }: { a: AssignmentSummary; phase: AssignmentPhase; now: Date }) {
  const due = new Date(a.dueAt)
  const release = new Date(a.releaseAt)
  const full = `Freigabe ${dateTimeFormat.format(release)} · Frist ${dateTimeFormat.format(due)}`
  if (phase === 'planned')
    return (
      <span title={full}>
        Freigabe <strong>{dayFormat.format(release)}</strong>
        <br />
        Frist {dayFormat.format(due)}
      </span>
    )
  if (phase === 'over') return <span title={full}>Frist {dayFormat.format(due)}</span>
  return (
    <span title={full}>
      Frist <strong>{dayFormat.format(due)}</strong>
      <br />
      {daysUntil(a.dueAt, now) <= 0
        ? `heute, ${timeFormat.format(due)} Uhr`
        : timeLeft(a.dueAt, now)}
    </span>
  )
}

/** Alle Hausaufgaben (#/host/hausaufgaben), gruppiert nach geplant / läuft / abgelaufen. */
export function AssignmentsPage({ api = defaultApi, now }: { api?: Api; now?: Date }) {
  const { confirm, dialog } = useConfirm()
  const navigate = useNavigate()
  const [at] = useState(() => now ?? new Date())
  const [list, setList] = useState<AssignmentSummary[] | null>(null)
  const [course, setCourse] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useNotice()
  const [busyId, setBusyId] = useState<string | null>(null)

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

  async function onDelete(a: AssignmentSummary) {
    if (!(await confirm(deleteQuestion(a.title, a.courseName)))) return
    setBusyId(a.id)
    try {
      await api.deleteAssignment(a.id)
      setList((l) => l?.filter((x) => x.id !== a.id) ?? null)
      setNotice(`Die Hausaufgabe „${a.title}“ wurde gelöscht.`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Löschen fehlgeschlagen.')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className={page.wide}>
      <div className={overview.pageHead}>
        <h1>Hausaufgaben</h1>
        <div className={overview.pageTools}>
          {yearCourse && (
            <Link to={`/host/hausaufgaben/kurs/${yearCourse[0]}`}>
              Jahresübersicht {yearCourse[1]}
            </Link>
          )}
          {courses.length > 1 && (
            <select
              className={setup.select}
              aria-label="Kurs"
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
          )}
        </div>
      </div>
      <p className={overview.intro}>
        Neue Hausaufgabe: in der <Link to="/host">Bibliothek</Link> beim Quiz auf „Als Hausaufgabe“.
        Die Kinder melden sich mit ihrer Lernkrümel-Karte an, die druckst du unter{' '}
        <Link to="/host/teams">Kurslisten</Link>.
      </p>
      {error && (
        <div role="alert" className={lib.errors}>
          {error}
        </div>
      )}
      <Toast>{notice}</Toast>
      {list === null && !error && <Loading label="Lade Hausaufgaben …" shape="rows" />}
      {list?.length === 0 && <p className={page.muted}>Noch keine Hausaufgaben.</p>}
      {list !== null && (
        <div className={`${overview.groups} fade-in`}>
          {GROUPS.map(({ phase, title }) => {
            const items = shown.filter((a) => assignmentPhase(a.releaseAt, a.dueAt, at) === phase)
            if (items.length === 0) return null
            return (
              <section key={phase} aria-label={title} className={overview.group}>
                <h2>{title}</h2>
                <OverviewList>
                  {items.map((a) => (
                    <OverviewRow
                      key={a.id}
                      to={`/host/hausaufgaben/${a.id}`}
                      title={a.title}
                      meta={`${a.courseName} · ${a.questionCount} ${a.questionCount === 1 ? 'Frage' : 'Fragen'}`}
                      middle={
                        phase === 'planned' ? (
                          <span className={overview.small}>noch nicht freigegeben</span>
                        ) : (
                          <>
                            <Progress value={a.finished} max={a.students} />
                            <span className={overview.small}>
                              <strong>
                                {a.finished} / {a.students} erledigt
                              </strong>
                              {a.late > 0 && ` · ${a.late} verspätet`}
                              {a.averageScore !== null &&
                                ` · ⌀\u00a0${scorePercent(a.averageScore)}\u00a0%`}
                            </span>
                          </>
                        )
                      }
                      aside={<Dates a={a} phase={phase} now={at} />}
                      menu={[
                        {
                          label: 'Übersicht öffnen',
                          onSelect: () => navigate(`/host/hausaufgaben/${a.id}`),
                        },
                        {
                          label: 'Bearbeiten',
                          onSelect: () => navigate(`/host/hausaufgaben/${a.id}/bearbeiten`),
                        },
                        {
                          label: 'Löschen',
                          tone: 'danger',
                          disabled: busyId === a.id,
                          onSelect: () => void onDelete(a),
                        },
                      ]}
                    />
                  ))}
                </OverviewList>
              </section>
            )
          })}
        </div>
      )}
      {dialog}
    </div>
  )
}
