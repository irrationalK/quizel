import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { kruemelSummary, needsAnswer } from '../../core/kruemel'
import { resultKind } from '../../core/summary'
import { MathText } from '../../math/MathText'
import { QuestionMedia } from '../../math/QuestionMedia'
import { getModule } from '../../questions/registry'
import { Button, Card, Loading, ResultBadge, Sticker } from '../../ui'
import { usePageTitle } from '../../ui/pageTitle'
import { errorMessage, type MyAttempt, type StudentAssignment } from '../backend'
import { useKruemel } from './context'
import { formatDue, percent } from './format'
import styles from './Kruemel.module.css'
import { isClosed, questionMarks, revealInfo, startIndex } from './progress'
import { useDraft } from './useDraft'

type Loaded = {
  assignment: StudentAssignment
  attempts: MyAttempt[]
  drafts: Record<number, unknown>
}

function AttemptResult({ attempt }: { attempt: MyAttempt }) {
  if (attempt.correctness === null) return <h2>Danke für deine Antwort!</h2>
  const kind = resultKind(attempt.correctness)
  const label =
    kind === 'correct'
      ? 'Richtig!'
      : kind === 'partial'
        ? `Teilweise richtig – ${percent(attempt.correctness)}`
        : 'Leider falsch'
  return <ResultBadge pop kind={kind} label={label} />
}

/** Eine Hausaufgabe bearbeiten (#/aufgabe/:id): Frage für Frage, zwei Versuche, dann Lösung. */
export function WorkPage({ now }: { now?: () => Date }) {
  const { id = '' } = useParams()
  const { backend, me } = useKruemel()
  const [data, setData] = useState<Loaded | null>(null)
  const [error, setError] = useState<string | null>(null)
  // aktuelle Frage bzw. 'result' für die Ergebnisseite
  const [view, setView] = useState<number | 'result'>(0)
  const [retry, setRetry] = useState(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [at] = useState(() => (now ? now() : new Date()))
  usePageTitle(data?.assignment.title, 'Lernkrümel')

  useEffect(() => {
    let active = true
    Promise.all([backend.assignment(id), backend.myAttempts(id), backend.myDrafts(id)]).then(
      ([assignment, attempts, drafts]) => {
        if (!active) return
        setData({ assignment, attempts, drafts })
        const start = startIndex(assignment.questions, attempts)
        setView(start < 0 ? 'result' : start)
      },
      (e: unknown) => active && setError(errorMessage(e)),
    )
    return () => {
      active = false
    }
  }, [backend, id])

  const saveDraft = useCallback(
    (index: number, payload: unknown) => backend.saveDraft(id, index, payload),
    [backend, id],
  )
  const draft = useDraft(saveDraft)

  const summary = useMemo(
    () => (data ? kruemelSummary(data.assignment.questions, data.attempts) : null),
    [data],
  )

  if (error) {
    return (
      <>
        <p role="alert" className={styles.error}>
          {error}
        </p>
        <Link to="/">← Meine Hausaufgaben</Link>
      </>
    )
  }
  if (!data || !summary) return <Loading label="Lade Hausaufgabe …" />

  const { assignment, attempts } = data
  const questions = assignment.questions
  const total = questions.length
  const closedCount = questions.filter((_, i) => isClosed(attempts, i)).length
  const required = questions.filter((q) => needsAnswer(q.type)).length
  const over = at > new Date(assignment.dueAt)
  const finished = closedCount >= required

  function go(next: number | 'result') {
    draft.flush()
    setRetry(false)
    setNotice(null)
    setView(next)
    window.scrollTo?.({ top: 0 })
  }

  async function submit(index: number, payload: unknown) {
    draft.cancel()
    setBusy(true)
    setNotice(null)
    try {
      const r = await backend.check(id, index, payload)
      const attempt: MyAttempt = {
        questionIndex: index,
        attempt: r.attempt,
        payload,
        correctness: r.correctness,
        feedback: r.feedback,
        closed: r.closed,
        reveal: r.reveal,
        late: r.late,
        createdAt: new Date().toISOString(),
      }
      setData((d) =>
        d
          ? {
              ...d,
              attempts: [...d.attempts, attempt],
              drafts: { ...d.drafts, [index]: undefined },
            }
          : d,
      )
      setRetry(false)
    } catch (e) {
      setNotice(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const header = (
    <div className={styles.progress}>
      <strong>{assignment.title}</strong>
      <div
        className={styles.bar}
        role="progressbar"
        aria-label="Fortschritt"
        aria-valuemin={0}
        aria-valuemax={required}
        aria-valuenow={closedCount}
      >
        <span style={{ width: `${required ? (closedCount / required) * 100 : 100}%` }} />
      </div>
      {over && !finished && (
        <Sticker tone="yellow-soft" rotate={-1}>
          Frist vorbei ({formatDue(assignment.dueAt)}) – deine Abgabe zählt als verspätet
        </Sticker>
      )}
    </div>
  )

  if (view === 'result') {
    const open = questions
      .map((q, i) => (needsAnswer(q.type) && !isClosed(attempts, i) ? i : -1))
      .filter((i) => i >= 0)
    return (
      <>
        {header}
        <Card pop className={styles.result}>
          <h1>{finished ? 'Geschafft!' : 'Zwischenstand'}</h1>
          {summary.graded > 0 && <p className={styles.big}>{percent(summary.score)}</p>}
          {summary.graded > 0 && (
            <p>
              {summary.correct} von {summary.graded} Fragen richtig
            </p>
          )}
          {summary.improved > 0 && (
            <p>
              In Versuch 2 verbessert: {summary.improved}{' '}
              {summary.improved === 1 ? 'Frage' : 'Fragen'} 💪
            </p>
          )}
          {finished && attempts.some((a) => a.late) && (
            <Sticker tone="yellow-soft">⏰ verspätet abgegeben</Sticker>
          )}
        </Card>
        {open.length > 0 && (
          <Card className={styles.question}>
            <p>
              Noch offen: {open.length === 1 ? 'Frage' : 'Fragen'}{' '}
              {open.map((i) => i + 1).join(', ')}. Nicht bearbeitete Fragen zählen 0 %.
            </p>
            <Button onClick={() => go(open[0])}>Weiter bearbeiten</Button>
          </Card>
        )}
        {summary.tags.length > 0 && (
          <Card className={styles.question}>
            <h2>Nach Themen</h2>
            <ul className={styles.tags}>
              {summary.tags.map((t) => (
                <li key={t.tag}>
                  <span>{t.tag}</span>
                  <strong>
                    {t.correct} / {t.total} richtig
                  </strong>
                </li>
              ))}
            </ul>
          </Card>
        )}
        <Card className={styles.question}>
          <h2>Alle Fragen</h2>
          <ul className={styles.marks}>
            {questionMarks(questions, attempts).map((m, i) => (
              <li key={i}>
                <button
                  type="button"
                  className={`${styles.mark} ${styles[m.className]}`}
                  aria-label={`Frage ${i + 1}: ${m.text}`}
                  title={m.text}
                  onClick={() => go(i)}
                >
                  <small>{i + 1}</small>
                  <strong aria-hidden>{m.symbol}</strong>
                </button>
              </li>
            ))}
          </ul>
        </Card>
        <div className={styles.actions}>
          <Button tone="paper" onClick={() => go(0)}>
            Antworten ansehen
          </Button>
          <Link to="/">Zu meinen Hausaufgaben</Link>
        </div>
      </>
    )
  }

  const index = view
  const q = questions[index]
  const mod = getModule(q.type)
  const own = attempts.filter((a) => a.questionIndex === index)
  const last = own[own.length - 1] ?? null
  const closed = own.some((a) => a.closed)
  const answering = needsAnswer(q.type) && !closed && (own.length === 0 || retry)
  const isPoll = q.type === 'poll'
  const next = () => go(index + 1 < total ? index + 1 : 'result')

  return (
    <>
      {header}
      <Card className={styles.question} key={index}>
        <span className={styles.muted}>
          Frage {index + 1} von {total}
        </span>
        <MathText block text={q.prompt} className={styles.prompt} />
        <QuestionMedia media={q.media} variant="device" />

        {answering && mod && (
          <mod.PlayerView
            key={`${index}:${own.length}`}
            question={q}
            data={q.data}
            showPrompt
            shuffleSeed={assignment.settings.shuffleOptions ? `${me?.studentId}:${q.id}` : null}
            disabled={busy}
            submitLabel={isPoll ? 'Abgeben' : 'Prüfen'}
            initialAnswer={(retry ? last?.payload : data.drafts[index]) ?? null}
            onDraft={(payload) => draft.update(index, payload)}
            onSubmit={(payload) => void submit(index, payload)}
          />
        )}
        {answering && !mod && <p>Dieser Aufgabentyp wird noch nicht unterstützt.</p>}

        {!answering && own.length > 1 && own[0].correctness !== null && (
          <p className={styles.firstTry}>
            1. Versuch:{' '}
            {resultKind(own[0].correctness) === 'partial'
              ? `teilweise richtig – ${percent(own[0].correctness)}`
              : resultKind(own[0].correctness) === 'correct'
                ? 'richtig'
                : 'falsch'}
            {' · '}2. Versuch:
          </p>
        )}
        {!answering && last && (
          <div className={styles.result} role="status">
            <AttemptResult attempt={last} />
            {!closed && <p>Noch ein Versuch! Schau dir deine Antwort noch einmal an.</p>}
          </div>
        )}
        {!answering && last?.feedback && (
          <Card tone="yellow-soft" padding="sm">
            <MathText block text={last.feedback} />
          </Card>
        )}
        {closed &&
          last &&
          mod &&
          (() => {
            const reveal = revealInfo(q, own.find((a) => a.closed) ?? last)
            return reveal ? (
              <>
                {!isPoll && <strong>Richtige Lösung</strong>}
                <mod.RevealView
                  question={q}
                  data={q.data}
                  reveal={reveal}
                  myAnswer={last.payload}
                  compact
                  solo
                />
                {reveal.explanation && (
                  <Card tone="yellow-soft" padding="sm">
                    <strong>Erklärung</strong>
                    <MathText block text={reveal.explanation} />
                  </Card>
                )}
              </>
            ) : null
          })()}
        {notice && (
          <p role="alert" className={styles.error}>
            {notice}
          </p>
        )}
      </Card>

      <div className={styles.actions}>
        {index > 0 ? (
          <Button tone="paper" size="sm" onClick={() => go(index - 1)}>
            ← Zurück
          </Button>
        ) : (
          <Link to="/">← Übersicht</Link>
        )}
        {finished && index + 1 < total && (
          <Button tone="paper" size="sm" onClick={() => go('result')}>
            Alle Fragen
          </Button>
        )}
        {!answering && last && !closed && (
          <Button onClick={() => setRetry(true)}>Zweiter Versuch</Button>
        )}
        {(closed || !needsAnswer(q.type)) && <Button onClick={next}>Weiter</Button>}
        {answering && (
          <Button tone="paper" size="sm" onClick={next}>
            Später
          </Button>
        )}
      </div>
    </>
  )
}
