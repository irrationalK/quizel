import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import page from '../../app/Page.module.css'
import { resolveSettings } from '../../core/settings'
import type { QuestionType } from '../../core/types'
import { canUploadImages, uploadImage } from '../../lib/images'
import { getQuizDraft, updateQuiz } from '../../lib/quizzes'
import { ImageUploadContext, type UploadImage } from '../../questions/shared/editor/imageUpload'
import { Button, Loading, Menu, Modal, Toast } from '../../ui'
import { usePageTitle } from '../../ui/pageTitle'
import { useMediaQuery } from '../../ui/useMediaQuery'
import styles from './Editor.module.css'
import {
  addQuestion,
  duplicateQuestion,
  insertQuestion,
  moveQuestion,
  removeQuestion,
  updateQuestion,
  validateQuiz,
  type EditorQuiz,
} from './editorState'
import { PreviewPanel } from './PreviewPanel'
import { QuestionForm } from './QuestionForm'
import { QuestionList, type Selection } from './QuestionList'
import { QuizSettingsForm } from './QuizSettingsForm'
import { TypePicker } from './TypePicker'
import { downloadFile, slugify } from '../library/download'
import { libraryPath } from '../library/libraryPath'
import { toQuizFile, type Question } from '../../core/quizSchema'
import { useAutosave, type SaveStatus } from './useAutosave'

const STATUS_TEXT: Record<SaveStatus, string> = {
  saved: 'Gespeichert',
  pending: 'Ungespeichert …',
  saving: 'Speichert …',
  error: 'Nicht gespeichert',
}

/** Quiz-Editor (#/host/quiz/:id) mit Live-Vorschau */
export function EditorPage() {
  const { id = '' } = useParams()
  const save = useCallback((q: EditorQuiz) => updateQuiz(id, q).then(() => undefined), [id])
  const load = useCallback(() => getQuizDraft(id), [id])
  const [upload, setUpload] = useState<UploadImage | null>(null)
  useEffect(() => {
    let active = true
    // Bild-Upload vorerst nur für einzeln freigeschaltete Lehrkräfte
    void canUploadImages().then((ok) => active && ok && setUpload(() => uploadImage))
    return () => {
      active = false
    }
  }, [])
  return (
    <ImageUploadContext.Provider value={upload}>
      <QuizEditor key={id} id={id} load={load} save={save} />
    </ImageUploadContext.Provider>
  )
}

type EditorProps = {
  id: string
  load(): Promise<EditorQuiz & { folderId?: string | null }>
  save(quiz: EditorQuiz): Promise<void>
}

export function QuizEditor({ id, load, save }: EditorProps) {
  const navigate = useNavigate()
  const [quiz, setQuiz] = useState<EditorQuiz | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [selected, setSelected] = useState<Selection>(0)
  const [picking, setPicking] = useState(false)
  // Vorschau neben dem Formular nur bei genug Platz, sonst als Fenster über die Leiste unten
  const wide = useMediaQuery('(min-width: 1201px)', true)
  const phone = useMediaQuery('(max-width: 760px)')
  const [previewing, setPreviewing] = useState(false)
  const [folderId, setFolderId] = useState<string | null>(null)
  // zuletzt gelöschte Frage – kurz „Rückgängig“ anbieten statt vorher nachzufragen
  const [removed, setRemoved] = useState<{ question: Question; index: number } | null>(null)
  const autosave = useAutosave(quiz, save)
  const { reset } = autosave
  usePageTitle(quiz?.title && `Editor: ${quiz.title}`)

  useEffect(() => {
    let active = true
    load().then(
      (draft) => {
        if (!active) return
        const q: EditorQuiz = {
          title: draft.title,
          description: draft.description,
          tags: draft.tags,
          settings: draft.settings,
          questions: draft.questions,
        }
        reset(q)
        setQuiz(q)
        setFolderId(draft.folderId ?? null)
        setSelected(q.questions.length ? 0 : 'quiz')
      },
      (e: unknown) => active && setLoadError(e instanceof Error ? e.message : String(e)),
    )
    return () => {
      active = false
    }
  }, [load, reset])

  const issues = useMemo(() => (quiz ? validateQuiz(quiz) : null), [quiz])

  useEffect(() => {
    if (!removed) return
    const t = setTimeout(() => setRemoved(null), 8000)
    return () => clearTimeout(t)
  }, [removed])

  if (loadError) {
    return (
      <div className={page.narrow}>
        <p role="alert">{loadError}</p>
        <Link to="/host">Zur Bibliothek</Link>
      </div>
    )
  }
  if (!quiz || !issues) return <Loading label="Lade Quiz …" />

  const index = typeof selected === 'number' && selected < quiz.questions.length ? selected : null
  const question = index === null ? null : quiz.questions[index]
  const settings = resolveSettings(quiz.settings)

  function add(type: QuestionType) {
    const after = index ?? quiz!.questions.length - 1
    const r = addQuestion(quiz!, type, after)
    setQuiz(r.quiz)
    setSelected(r.index)
    setPicking(false)
  }

  function remove(i: number) {
    const next = removeQuestion(quiz!, i)
    setRemoved({ question: quiz!.questions[i], index: i })
    setQuiz(next)
    setSelected(next.questions.length ? Math.min(i, next.questions.length - 1) : 'quiz')
  }

  function undoRemove() {
    if (!removed) return
    setQuiz(insertQuestion(quiz!, removed.question, removed.index))
    setSelected(Math.min(removed.index, quiz!.questions.length))
    setRemoved(null)
  }

  function move(from: number, to: number) {
    setQuiz(moveQuestion(quiz!, from, to))
    if (selected === from) setSelected(to)
    else if (typeof selected === 'number') {
      // Auswahl folgt ihrer Frage
      if (from < selected && to >= selected) setSelected(selected - 1)
      else if (from > selected && to <= selected) setSelected(selected + 1)
    }
  }

  const firstProblem =
    issues.quiz.length > 0 ? 'quiz' : issues.questions.findIndex((e) => e.length > 0)

  async function start() {
    await autosave.flush()
    navigate(`/host/quiz/${id}/start`)
  }

  /** Quiz als JSON-Datei herunterladen (zum Teilen, Import über die Bibliothek) */
  function exportJson() {
    if (!quiz) return
    downloadFile(`${slugify(quiz.title)}.quizel.json`, JSON.stringify(toQuizFile(quiz), null, 2))
  }

  async function test() {
    await autosave.flush()
    navigate(`/host/quiz/${id}/test`)
  }

  const testButton = (
    <Button tone="paper" disabled={issues.count > 0} onClick={() => void test()}>
      Testen
    </Button>
  )
  const preview = (
    <PreviewPanel
      title={quiz.title}
      settings={quiz.settings}
      question={question ?? quiz.questions[0] ?? null}
      index={index ?? 0}
      count={quiz.questions.length}
      errors={issues.questions[index ?? 0] ?? []}
      initialView={phone ? 'phone' : 'beamer'}
    />
  )

  return (
    <div className={`${styles.page} fade-in`}>
      <div className={styles.bar}>
        <Link to={libraryPath(folderId)} className={styles.back}>
          ← Bibliothek
        </Link>
        <h1 className={styles.barTitle}>{quiz.title || 'Ohne Titel'}</h1>
        <span
          className={`${styles.status} ${autosave.status === 'error' ? styles.statusError : ''}`}
          role="status"
        >
          {STATUS_TEXT[autosave.status]}
          {issues.count === 0 && <span className={styles.ok}> · bereit ✓</span>}
        </span>
        {autosave.status === 'error' && (
          <Button tone="paper" size="sm" onClick={() => void autosave.flush()}>
            Erneut speichern
          </Button>
        )}
        {issues.count > 0 ? (
          <Button
            tone="red-soft"
            size="sm"
            onClick={() => setSelected(firstProblem === -1 ? 'quiz' : firstProblem)}
          >
            {issues.count === 1 ? '1 Problem' : `${issues.count} Probleme`} – zeigen
          </Button>
        ) : null}
        <Menu
          label="⋯"
          ariaLabel="Weitere Aktionen"
          items={[
            {
              label: 'Als Datei exportieren',
              disabled: issues.count > 0,
              onSelect: exportJson,
            },
          ]}
        />
        {wide && testButton}
        <Button disabled={issues.count > 0} onClick={() => void start()}>
          Spiel starten
        </Button>
      </div>
      {autosave.error && (
        <p role="alert" className={styles.saveError}>
          {autosave.error}
        </p>
      )}

      <div className={styles.layout}>
        <QuestionList
          questions={quiz.questions}
          errors={issues.questions}
          quizErrors={issues.quiz.length}
          selected={selected}
          onSelect={setSelected}
          onMove={move}
          onAdd={() => setPicking(true)}
        />
        <div className={styles.main}>
          {question && index !== null ? (
            <QuestionForm
              key={question.id}
              question={question}
              index={index}
              errors={issues.questions[index]}
              defaultTimeLimit={settings.defaultTimeLimit}
              onChange={(q) => setQuiz(updateQuestion(quiz, index, q))}
              onDuplicate={() => {
                setQuiz(duplicateQuestion(quiz, index))
                setSelected(index + 1)
              }}
              onRemove={() => remove(index)}
            />
          ) : (
            <QuizSettingsForm quiz={quiz} issues={issues.quiz} onChange={setQuiz} />
          )}
        </div>
        {wide && preview}
      </div>
      {!wide && (
        <div className={styles.bottomBar}>
          <Button className={styles.previewButton} onClick={() => setPreviewing(true)}>
            Vorschau
          </Button>
          {testButton}
        </div>
      )}
      {!wide && previewing && (
        <Modal title="Vorschau" size="xl" onClose={() => setPreviewing(false)}>
          {preview}
        </Modal>
      )}
      {picking && <TypePicker onPick={add} onClose={() => setPicking(false)} />}
      <Toast tone="yellow-soft">
        {removed && (
          <>
            <span>Frage {removed.index + 1} gelöscht.</span>
            <Button tone="paper" size="sm" onClick={undoRemove}>
              Rückgängig
            </Button>
          </>
        )}
      </Toast>
    </div>
  )
}
