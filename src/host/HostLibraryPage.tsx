import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import page from '../app/Page.module.css'
import { toQuizFile } from '../core/quizSchema'
import {
  createQuiz,
  deleteQuiz,
  getQuiz,
  getQuizDraft,
  listQuizzes,
  type QuizSummary,
} from '../lib/quizzes'
import { createQuestion } from './editor/editorState'
import { Button, Card, Input } from '../ui'
import { downloadFile, slugify } from './library/download'
import { filterQuizzes } from './library/filterQuizzes'
import { ImageStorage } from './library/ImageStorage'
import { ImportCard } from './library/ImportCard'
import { RunningGames } from './library/RunningGames'
import styles from './library/Library.module.css'

const dateFormat = new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium' })

/** Quiz-Bibliothek der Lehrkraft (#/host). */
export function HostLibraryPage() {
  const navigate = useNavigate()
  const [quizzes, setQuizzes] = useState<QuizSummary[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      setQuizzes(await listQuizzes())
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Die Quizze konnten nicht geladen werden.')
    }
  }, [])

  useEffect(() => {
    let active = true
    listQuizzes().then(
      (list) => active && setQuizzes(list),
      (e: unknown) =>
        active &&
        setError(e instanceof Error ? e.message : 'Die Quizze konnten nicht geladen werden.'),
    )
    return () => {
      active = false
    }
  }, [])

  async function onExport(id: string) {
    setBusyId(id)
    try {
      const quiz = await getQuiz(id)
      const file = toQuizFile(quiz)
      downloadFile(`${slugify(quiz.title)}.quizel.json`, JSON.stringify(file, null, 2))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export fehlgeschlagen.')
    } finally {
      setBusyId(null)
    }
  }

  async function onCreate() {
    setBusyId('new')
    try {
      const id = await createQuiz({
        title: 'Neues Quiz',
        tags: [],
        settings: {},
        questions: [createQuestion('mc', [])],
      })
      navigate(`/host/quiz/${id}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Das Quiz konnte nicht angelegt werden.')
      setBusyId(null)
    }
  }

  async function onDuplicate(q: QuizSummary) {
    setBusyId(q.id)
    try {
      const draft = await getQuizDraft(q.id)
      await createQuiz({
        title: `${draft.title} (Kopie)`.slice(0, 200),
        description: draft.description || undefined,
        tags: draft.tags,
        settings: draft.settings,
        questions: draft.questions,
      })
      setNotice(`„${q.title}“ wurde dupliziert.`)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Duplizieren fehlgeschlagen.')
    } finally {
      setBusyId(null)
    }
  }

  async function onDelete(q: QuizSummary) {
    if (!window.confirm(`„${q.title}“ wirklich löschen? Das lässt sich nicht rückgängig machen.`)) {
      return
    }
    setBusyId(q.id)
    try {
      await deleteQuiz(q.id)
      setNotice(`„${q.title}“ wurde gelöscht.`)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Löschen fehlgeschlagen.')
    } finally {
      setBusyId(null)
    }
  }

  const visible = quizzes ? filterQuizzes(quizzes, query) : []

  return (
    <div className={page.wide}>
      <div className={styles.toolbar}>
        <h1>Quiz-Bibliothek</h1>
        <Button disabled={busyId === 'new'} onClick={() => void onCreate()}>
          + Neues Quiz
        </Button>
        <Link to="/host/teams" className={styles.toolbarLink}>
          Team-Listen
        </Link>
        <Link to="/host/games" className={styles.toolbarLink}>
          Vergangene Spiele
        </Link>
        <div className={styles.search}>
          <Input
            label="Suchen"
            type="search"
            placeholder="Titel oder Tag, z. B. EF"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <RunningGames />

      {error && (
        <div role="alert" className={styles.errors}>
          {error}
        </div>
      )}
      {notice && (
        <div role="status" className={styles.status}>
          {notice}
        </div>
      )}

      {quizzes === null && !error && <p className={page.muted}>Lade Quizze …</p>}
      {quizzes?.length === 0 && (
        <p className={page.muted}>
          Noch keine Quizze. Lege ein neues Quiz an oder importiere unten eine JSON-Datei.
        </p>
      )}
      {quizzes && quizzes.length > 0 && visible.length === 0 && (
        <p className={page.muted}>Kein Quiz passt zu „{query}“.</p>
      )}

      <ul className={styles.list}>
        {visible.map((q) => (
          <li key={q.id}>
            <Card className={styles.quiz}>
              <h3>{q.title}</h3>
              {q.description && <p className={styles.meta}>{q.description}</p>}
              <p className={styles.meta}>
                {q.questionCount} {q.questionCount === 1 ? 'Frage' : 'Fragen'} · geändert am{' '}
                {dateFormat.format(new Date(q.updatedAt))}
              </p>
              {q.tags.length > 0 && (
                <div className={styles.tags}>
                  {q.tags.map((t) => (
                    <button
                      key={t}
                      type="button"
                      className={styles.tag}
                      title={`Nach „${t}“ suchen`}
                      onClick={() => setQuery(t)}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              )}
              <div className={styles.actions}>
                <Button
                  disabled={q.questionCount === 0}
                  onClick={() => navigate(`/host/quiz/${q.id}/start`)}
                >
                  Spiel starten
                </Button>
                <Button tone="paper" size="sm" onClick={() => navigate(`/host/quiz/${q.id}`)}>
                  Bearbeiten
                </Button>
                <Button
                  tone="paper"
                  size="sm"
                  disabled={busyId === q.id}
                  onClick={() => void onDuplicate(q)}
                >
                  Duplizieren
                </Button>
                <Button
                  tone="paper"
                  size="sm"
                  disabled={busyId === q.id}
                  onClick={() => void onExport(q.id)}
                >
                  Exportieren
                </Button>
                <Button
                  tone="red-soft"
                  size="sm"
                  disabled={busyId === q.id}
                  onClick={() => void onDelete(q)}
                >
                  Löschen
                </Button>
              </div>
            </Card>
          </li>
        ))}
      </ul>

      <ImportCard
        onImported={() => {
          setNotice('Das Quiz wurde importiert.')
          setQuery('')
          void load()
        }}
      />
      <ImageStorage />
      <p className={page.muted}>
        Ein Beispiel-Quiz liegt im Repository unter <code>quizzes/examples/</code>. Zur{' '}
        <Link to="/styleguide">Style-Guide-Seite</Link>.
      </p>
    </div>
  )
}
