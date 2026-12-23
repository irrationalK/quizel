import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { errorMessage, type MyAssignment } from '../backend'
import { useKruemel } from './context'
import { formatDue, percent } from './format'
import { Loading } from '../../ui'
import styles from './Kruemel.module.css'
import { RedeemForm } from './RedeemForm'

function stateOf(a: MyAssignment, now: Date): { text: string; className: string } {
  if (a.finishedAt) {
    const score = a.score === null ? '' : ` · ${percent(a.score)}`
    return a.late
      ? { text: `⏰ verspätet${score}`, className: styles.late }
      : { text: `✓ erledigt${score}`, className: styles.done }
  }
  const over = now > new Date(a.dueAt)
  if (a.startedAt) {
    return {
      text: `… angefangen (${a.closedCount}/${a.questionCount})${over ? ' · Frist vorbei' : ''}`,
      className: styles.started,
    }
  }
  return {
    text: over ? '– offen · Frist vorbei' : `– offen · bis ${formatDue(a.dueAt)}`,
    className: styles.open,
  }
}

/** Startseite: „Meine Hausaufgaben“ bzw. Karte scannen. */
export function HomePage({ now }: { now?: () => Date }) {
  const { backend, me, error: startError } = useKruemel()
  const navigate = useNavigate()
  const [list, setList] = useState<MyAssignment[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [at] = useState(() => (now ? now() : new Date()))

  useEffect(() => {
    if (!me) return
    let active = true
    backend.myAssignments().then(
      (l) => active && setList(l),
      (e: unknown) => active && setError(errorMessage(e)),
    )
    return () => {
      active = false
    }
  }, [backend, me])

  // dringendste zuerst; erledigte mit der neuesten Frist oben
  const open = (list ?? [])
    .filter((a) => !a.finishedAt)
    .sort((x, y) => x.dueAt.localeCompare(y.dueAt))
  const done = (list ?? [])
    .filter((a) => a.finishedAt)
    .sort((x, y) => y.dueAt.localeCompare(x.dueAt))

  const item = (a: MyAssignment) => {
    const state = stateOf(a, at)
    return (
      <li key={a.id}>
        <button type="button" className={styles.item} onClick={() => navigate(`/aufgabe/${a.id}`)}>
          <h3>{a.title}</h3>
          <span className={`${styles.state} ${state.className}`}>{state.text}</span>
          {a.note && <span className={styles.muted}>{a.note}</span>}
        </button>
      </li>
    )
  }

  if (me === undefined) {
    return startError ? (
      <p role="alert" className={styles.error}>
        {startError}
      </p>
    ) : (
      <Loading shape="rows" count={3} />
    )
  }
  if (me === null) return <RedeemForm />

  return (
    <>
      <h1>Meine Hausaufgaben</h1>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
      {list === null && !error && <Loading shape="rows" count={3} />}
      {list?.length === 0 && (
        <p className={styles.muted}>Gerade gibt es keine Hausaufgaben. Schön! 🍪</p>
      )}
      {open.length > 0 && (
        <section className={styles.section} aria-labelledby="todo">
          <h2 id="todo">Zu erledigen</h2>
          <ul className={styles.list}>{open.map(item)}</ul>
        </section>
      )}
      {done.length > 0 && (
        <section className={styles.section} aria-labelledby="done">
          <h2 id="done">Erledigt</h2>
          <p className={styles.muted}>
            Tippe eine Hausaufgabe an, um deine Antworten, die Lösungen und Erklärungen noch einmal
            anzusehen – gut zum Wiederholen.
          </p>
          <ul className={styles.list}>{done.map(item)}</ul>
        </section>
      )}
    </>
  )
}
