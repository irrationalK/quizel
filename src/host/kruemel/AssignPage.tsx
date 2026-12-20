import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import page from '../../app/Page.module.css'
import type { CourseList } from '../../core/courses'
import { defaultDueAt, fromLocalInput, toLocalInput, validateAssignment } from '../../core/kruemel'
import { listCourseLists } from '../../lib/courseLists'
import { createAssignment, type AssignmentInput } from '../../lib/kruemel'
import { getQuiz, type StoredQuiz } from '../../lib/quizzes'
import { Button, Card, Input, TextArea, Toggle } from '../../ui'
import { libraryPath } from '../library/libraryPath'
import setup from '../setup/Setup.module.css'

type Api = {
  getQuiz(id: string): Promise<StoredQuiz>
  listCourseLists(): Promise<CourseList[]>
  createAssignment(input: AssignmentInput): Promise<string>
}

const defaultApi: Api = { getQuiz, listCourseLists, createAssignment }

const LAST_COURSE_KEY = 'quizel.kruemel.lastCourse'

function lastCourse(): string | null {
  try {
    return localStorage.getItem(LAST_COURSE_KEY)
  } catch {
    return null
  }
}

/** Als Hausaufgabe aufgeben (#/host/quiz/:id/hausaufgabe), KRUEMEL.md 4. */
export function AssignPage({ api = defaultApi, now }: { api?: Api; now?: Date }) {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [start] = useState(() => now ?? new Date())
  const [quiz, setQuiz] = useState<StoredQuiz | null>(null)
  const [courses, setCourses] = useState<CourseList[] | null>(null)
  const [courseId, setCourseId] = useState<string | null>(null)
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [release, setRelease] = useState(() => toLocalInput(start))
  const [due, setDue] = useState(() => toLocalInput(defaultDueAt(start)))
  const [shuffle, setShuffle] = useState(true)
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    Promise.all([api.getQuiz(id), api.listCourseLists()]).then(
      ([q, list]) => {
        if (!active) return
        setQuiz(q)
        setTitle(q.title)
        setCourses(list)
        const last = lastCourse()
        setCourseId(list.find((c) => c.id === last)?.id ?? list[0]?.id ?? null)
      },
      (e: unknown) => active && setErrors([e instanceof Error ? e.message : String(e)]),
    )
    return () => {
      active = false
    }
  }, [api, id])

  async function submit() {
    if (!quiz) return
    const releaseAt = fromLocalInput(release)
    const dueAt = fromLocalInput(due)
    const problems = validateAssignment({ courseListId: courseId, title, releaseAt, dueAt })
    setErrors(problems)
    if (problems.length > 0 || !courseId || !releaseAt || !dueAt) return
    setBusy(true)
    try {
      const assignmentId = await api.createAssignment({
        quizId: quiz.id,
        courseListId: courseId,
        title,
        note,
        releaseAt,
        dueAt,
        settings: { shuffleOptions: shuffle },
        questions: quiz.questions,
      })
      try {
        localStorage.setItem(LAST_COURSE_KEY, courseId)
      } catch {
        // egal
      }
      navigate(`/host/hausaufgaben/${assignmentId}`)
    } catch (e) {
      setErrors([e instanceof Error ? e.message : 'Die Hausaufgabe konnte nicht angelegt werden.'])
      setBusy(false)
    }
  }

  return (
    <div className={page.narrow} style={{ maxWidth: 640 }}>
      <Link to={libraryPath(quiz?.folderId)}>← Bibliothek</Link>
      {!quiz && errors.length === 0 && <p className={page.muted}>Lade Quiz …</p>}
      {quiz && courses && (
        <Card pop className={page.stack}>
          <div className={setup.header}>
            <h1>Als Hausaufgabe aufgeben</h1>
            <p className={page.muted}>
              {quiz.title} · {quiz.questions.length}{' '}
              {quiz.questions.length === 1 ? 'Frage' : 'Fragen'}
            </p>
          </div>
          {courses.length === 0 ? (
            <p>
              Du hast noch keine Kursliste. Lege zuerst eine an:{' '}
              <Link to="/host/teams">Kurs- und Team-Listen</Link>.
            </p>
          ) : (
            <>
              <label className={setup.selectField}>
                <span className={setup.selectLabel}>Kursliste</span>
                <select
                  className={setup.select}
                  value={courseId ?? ''}
                  onChange={(e) => setCourseId(e.target.value)}
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.members.length})
                    </option>
                  ))}
                </select>
              </label>
              <Input
                label="Titel"
                maxLength={200}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
              <Input
                label="Freigabe"
                type="datetime-local"
                hint="Ab dann sehen die Kinder die Hausaufgabe."
                value={release}
                onChange={(e) => setRelease(e.target.value)}
              />
              <Input
                label="Abgabefrist"
                type="datetime-local"
                hint="Danach kann weiter bearbeitet werden, die Abgabe gilt dann als „verspätet“."
                value={due}
                onChange={(e) => setDue(e.target.value)}
              />
              <TextArea
                label="Hinweis an die Kinder (freiwillig)"
                rows={3}
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <Toggle label="Antworten pro Gerät mischen" checked={shuffle} onChange={setShuffle} />
              <p className={page.muted}>
                Zwei Versuche je Frage, der bessere zählt. Zeitlimits und Punkte des Quiz spielen
                keine Rolle. Spätere Änderungen am Quiz verändern die Hausaufgabe nicht.
              </p>
            </>
          )}
          {errors.length > 0 && (
            <ul role="alert" className={setup.error}>
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          {courses.length > 0 && (
            <div className={setup.actions}>
              <Button onClick={() => void submit()} disabled={busy}>
                {busy ? 'Wird aufgegeben …' : 'Hausaufgabe aufgeben'}
              </Button>
            </div>
          )}
        </Card>
      )}
      {!quiz && errors.length > 0 && (
        <ul role="alert" className={setup.error}>
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
