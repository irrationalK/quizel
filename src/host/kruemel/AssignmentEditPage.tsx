import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import page from '../../app/Page.module.css'
import type { CourseList } from '../../core/courses'
import {
  assignmentEditRules,
  fromLocalInput,
  toLocalInput,
  validateAssignment,
} from '../../core/kruemel'
import { listCourseLists } from '../../lib/courseLists'
import {
  getAssignment,
  updateAssignment,
  type AssignmentDetail,
  type AssignmentUpdate,
} from '../../lib/kruemel'
import { getQuiz, type StoredQuiz } from '../../lib/quizzes'
import { Button, Card, Toggle } from '../../ui'
import setup from '../setup/Setup.module.css'
import {
  AssignmentForm,
  type AssignmentFormLocks,
  type AssignmentFormValue,
} from './AssignmentForm'

type Api = {
  getAssignment(id: string): Promise<AssignmentDetail>
  listCourseLists(): Promise<CourseList[]>
  getQuiz(id: string): Promise<StoredQuiz>
  updateAssignment(input: AssignmentUpdate): Promise<void>
}

const defaultApi: Api = {
  getAssignment: (id) => getAssignment(id),
  listCourseLists,
  getQuiz,
  updateAssignment,
}

const LOCK_RELEASED = 'Nach der Freigabe nicht mehr änderbar.'
const LOCK_STARTED = 'Es hat schon jemand angefangen – die Freigabe bleibt.'

/** Hausaufgabe bearbeiten (#/host/hausaufgaben/:id/bearbeiten), KRUEMEL.md 4. */
export function AssignmentEditPage({ api = defaultApi, now }: { api?: Api; now?: Date }) {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [start] = useState(() => now ?? new Date())
  const [detail, setDetail] = useState<AssignmentDetail | null>(null)
  const [courses, setCourses] = useState<CourseList[] | null>(null)
  const [quiz, setQuiz] = useState<StoredQuiz | null>(null)
  const [form, setForm] = useState<AssignmentFormValue | null>(null)
  const [reloadQuestions, setReloadQuestions] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    Promise.all([api.getAssignment(id), api.listCourseLists()]).then(
      async ([d, list]) => {
        if (!active) return
        setDetail(d)
        setCourses(list)
        setForm({
          courseId: d.courseListId,
          title: d.title,
          note: d.note ?? '',
          release: toLocalInput(new Date(d.releaseAt)),
          due: toLocalInput(new Date(d.dueAt)),
          shuffle: d.settings.shuffleOptions,
        })
        // Fragen neu übernehmen geht nur vor der Freigabe und nur, wenn das Quiz noch existiert
        if (d.quizId && assignmentEditRules(d.releaseAt, d.started, start).everything) {
          const q = await api.getQuiz(d.quizId).catch(() => null)
          if (active) setQuiz(q)
        }
      },
      (e: unknown) => active && setErrors([e instanceof Error ? e.message : String(e)]),
    )
    return () => {
      active = false
    }
  }, [api, id, start])

  const rules = useMemo(
    () => (detail ? assignmentEditRules(detail.releaseAt, detail.started, start) : null),
    [detail, start],
  )
  const locks: AssignmentFormLocks = rules?.everything
    ? {}
    : {
        course: LOCK_RELEASED,
        shuffle: LOCK_RELEASED,
        release: rules?.release ? undefined : LOCK_STARTED,
      }

  async function submit() {
    if (!detail || !form || !rules) return
    const releaseAt = fromLocalInput(form.release)
    const dueAt = fromLocalInput(form.due)
    const problems = validateAssignment({
      courseListId: form.courseId,
      title: form.title,
      releaseAt,
      dueAt,
    })
    setErrors(problems)
    if (problems.length > 0 || !releaseAt || !dueAt) return
    setBusy(true)
    try {
      await api.updateAssignment({
        id: detail.id,
        title: form.title,
        note: form.note,
        // gesperrte Freigabe unverändert lassen (Eingabe ist minutengenau)
        releaseAt: rules.release ? releaseAt : new Date(detail.releaseAt),
        dueAt,
        ...(rules.everything
          ? {
              courseListId: form.courseId ?? detail.courseListId,
              settings: { shuffleOptions: form.shuffle },
              ...(reloadQuestions && quiz ? { questions: quiz.questions } : {}),
            }
          : {}),
      })
      navigate(`/host/hausaufgaben/${detail.id}`)
    } catch (e) {
      setErrors([
        e instanceof Error ? e.message : 'Die Hausaufgabe konnte nicht gespeichert werden.',
      ])
      setBusy(false)
    }
  }

  return (
    <div className={page.narrow} style={{ maxWidth: 640 }}>
      <Link to={`/host/hausaufgaben/${id}`}>← Zur Hausaufgabe</Link>
      {!detail && errors.length === 0 && <p className={page.muted}>Lade Hausaufgabe …</p>}
      {detail && courses && form && rules && (
        <Card pop className={page.stack}>
          <div className={setup.header}>
            <h1>Hausaufgabe bearbeiten</h1>
            <p className={page.muted}>
              {rules.everything
                ? 'Noch nicht freigegeben – alles lässt sich ändern.'
                : 'Schon freigegeben – Titel, Hinweis und Frist lassen sich ändern.'}
            </p>
          </div>
          <AssignmentForm
            courses={courses}
            value={form}
            onChange={(patch) => setForm((f) => (f ? { ...f, ...patch } : f))}
            locks={locks}
          />
          {rules.everything && quiz && (
            <Toggle
              label="Fragen neu aus dem Quiz übernehmen"
              hint={`Das Quiz „${quiz.title}“ hat jetzt ${quiz.questions.length} ${
                quiz.questions.length === 1 ? 'Frage' : 'Fragen'
              }, die Hausaufgabe ${detail.questions.length}.`}
              checked={reloadQuestions}
              onChange={setReloadQuestions}
            />
          )}
          {!rules.everything && (
            <p className={page.muted}>
              Eine verschobene Frist rechnet „verspätet“ für alle Abgaben neu aus.
            </p>
          )}
          {errors.length > 0 && (
            <ul role="alert" className={setup.error}>
              {errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          <div className={setup.actions}>
            <Button onClick={() => void submit()} disabled={busy}>
              {busy ? 'Wird gespeichert …' : 'Speichern'}
            </Button>
          </div>
        </Card>
      )}
      {!detail && errors.length > 0 && (
        <ul role="alert" className={setup.error}>
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
