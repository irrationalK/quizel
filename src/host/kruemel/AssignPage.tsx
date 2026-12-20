import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import page from '../../app/Page.module.css'
import type { CourseList } from '../../core/courses'
import { defaultDueAt, fromLocalInput, toLocalInput, validateAssignment } from '../../core/kruemel'
import { listCourseLists } from '../../lib/courseLists'
import { createAssignment, type AssignmentInput } from '../../lib/kruemel'
import { getQuiz, type StoredQuiz } from '../../lib/quizzes'
import { Button, Card } from '../../ui'
import { libraryPath } from '../library/libraryPath'
import setup from '../setup/Setup.module.css'
import { AssignmentForm, type AssignmentFormValue } from './AssignmentForm'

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
  const [form, setForm] = useState<AssignmentFormValue>(() => ({
    courseId: null,
    title: '',
    note: '',
    release: toLocalInput(start),
    due: toLocalInput(defaultDueAt(start)),
    shuffle: true,
  }))
  const update = (patch: Partial<AssignmentFormValue>) => setForm((f) => ({ ...f, ...patch }))
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    Promise.all([api.getQuiz(id), api.listCourseLists()]).then(
      ([q, list]) => {
        if (!active) return
        setQuiz(q)
        setCourses(list)
        const last = lastCourse()
        update({
          title: q.title,
          courseId: list.find((c) => c.id === last)?.id ?? list[0]?.id ?? null,
        })
      },
      (e: unknown) => active && setErrors([e instanceof Error ? e.message : String(e)]),
    )
    return () => {
      active = false
    }
  }, [api, id])

  async function submit() {
    if (!quiz) return
    const { courseId, title, note, shuffle } = form
    const releaseAt = fromLocalInput(form.release)
    const dueAt = fromLocalInput(form.due)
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
              <AssignmentForm courses={courses} value={form} onChange={update} />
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
