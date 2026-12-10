import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import page from '../../app/Page.module.css'
import type { GameRow } from '../../core/backend'
import type { GameSettings } from '../../core/settings'
import type { GameSetup } from '../../core/teams'
import { getQuiz, type StoredQuiz } from '../../lib/quizzes'
import { getLogicFor } from '../../questions/logicRegistry'
import { Button, Card, Input, Sticker } from '../../ui'
import { GameSetupForm } from '../setup/GameSetupForm'
import { frameUrl, TEST_CONTEXT_KEY, type TestFrameWindow } from './frameContext'
import { ScaledFrame } from './ScaledFrame'
import styles from './TestMode.module.css'
import { MAX_SIMULATED, TestRun } from './testRun'

type Simulation = { simulated: number; hitRate: number; teamAgreement: number }
type Active = { run: TestRun; settings: GameSettings; setup: GameSetup; key: string }

const BEAMER = { width: 1280, height: 720 }
const PHONE = { width: 390, height: 844 }

let runCounter = 0

type Quiz = Pick<StoredQuiz, 'title' | 'questions' | 'settings'>

/** Testmodus (#/host/quiz/:id/test, CLAUDE.md 7.5): Quiz im Browser durchspielen. */
export function TestModePage() {
  const { id = '' } = useParams()
  return <TestMode id={id} load={getQuiz} />
}

export function TestMode({ id, load }: { id: string; load(id: string): Promise<Quiz> }) {
  const [quiz, setQuiz] = useState<Quiz | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sim, setSim] = useState<Simulation>({
    simulated: 12,
    hitRate: 0.6,
    teamAgreement: 0.6,
  })
  const [active, setActive] = useState<Active | null>(null)
  const [busy, setBusy] = useState(false)
  const current = useRef<TestRun | null>(null)

  useEffect(() => {
    let alive = true
    load(id).then(
      (q) => alive && setQuiz(q),
      (e: unknown) => alive && setError(e instanceof Error ? e.message : String(e)),
    )
    return () => {
      alive = false
    }
  }, [id, load])

  // Seite verlassen: Simulation beenden, Spiel vergessen
  useEffect(
    () => () => {
      current.current?.stop()
      delete (window as TestFrameWindow)[TEST_CONTEXT_KEY]
    },
    [],
  )

  async function start(settings: GameSettings, setup: GameSetup) {
    if (!quiz) return
    current.current?.stop()
    setBusy(true)
    setError(null)
    try {
      const run = await TestRun.start({
        title: quiz.title,
        questions: quiz.questions,
        settings,
        setup,
        ...sim,
      })
      current.current = run
      ;(window as TestFrameWindow)[TEST_CONTEXT_KEY] = run
      setActive({ run, settings, setup, key: `run-${++runCounter}` })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Der Test konnte nicht starten.')
    } finally {
      setBusy(false)
    }
  }

  function back() {
    current.current?.stop()
    current.current = null
    setActive(null)
  }

  return (
    <div className={styles.page}>
      <div className={styles.bar}>
        <Link to={`/host/quiz/${id}`}>← Editor</Link>
        <h1 className={styles.title}>Testmodus</h1>
        <Sticker tone="blue-soft" rotate={-2}>
          nichts wird gespeichert
        </Sticker>
        {quiz && <span className={styles.status}>{quiz.title}</span>}
      </div>

      {error && (
        <div role="alert" className={page.narrow}>
          <p>{error}</p>
          <Link to={`/host/quiz/${id}`}>Zurück zum Editor</Link>
        </div>
      )}
      {!quiz && !error && <p className={page.muted}>Lade Quiz …</p>}

      {quiz && (
        // Formular bleibt erhalten (Modus, Teams …), während der Test läuft
        <div className={styles.setup} hidden={active !== null}>
          <Card pop className={page.stack}>
            <p className={page.muted}>
              Spiele das Quiz hier komplett durch: links der Beamer, rechts dein Handy. Alles läuft
              nur in diesem Browser – ohne PIN für echte SuS, nichts wird gespeichert.
            </p>
            <GameSetupForm
              initialSettings={quiz.settings}
              questions={quiz.questions}
              busy={busy}
              submitLabel={busy ? 'Startet …' : 'Test starten'}
              onSubmit={(s, setup) => void start(s, setup)}
            >
              <SimulationFields value={sim} onChange={setSim} disabled={busy} />
            </GameSetupForm>
          </Card>
        </div>
      )}

      {active && (
        <TestStage
          key={active.key}
          active={active}
          sim={sim}
          onBack={back}
          onRestart={() => void start(active.settings, active.setup)}
        />
      )}
    </div>
  )
}

function SimulationFields({
  value,
  onChange,
  disabled,
}: {
  value: Simulation
  onChange(next: Simulation): void
  disabled: boolean
}) {
  const percent = Math.round(value.hitRate * 100)
  const agreement = Math.round(value.teamAgreement * 100)
  return (
    <section className={styles.sim}>
      <h2 className={styles.heading}>Simulierte Mitspieler</h2>
      <Input
        label="Anzahl"
        hint={`0 bis ${MAX_SIMULATED}. Sie antworten zufällig verteilt über die Zeit.`}
        type="number"
        min={0}
        max={MAX_SIMULATED}
        disabled={disabled}
        value={value.simulated}
        onChange={(e) => {
          const n = Math.round(Number(e.target.value))
          if (Number.isFinite(n)) {
            onChange({ ...value, simulated: Math.max(0, Math.min(MAX_SIMULATED, n)) })
          }
        }}
      />
      <label className={styles.range}>
        Trefferquote: {percent} %
        <input
          type="range"
          min={0}
          max={100}
          step={10}
          disabled={disabled}
          value={percent}
          onChange={(e) => onChange({ ...value, hitRate: Number(e.target.value) / 100 })}
        />
        <span className={page.muted} style={{ fontWeight: 400 }}>
          Falsche Antworten wählen bevorzugt typische Fehler (Antworten mit Rückmeldung).
        </span>
      </label>
      <label className={styles.range}>
        Einigung im Team: {agreement} %
        <input
          type="range"
          min={0}
          max={100}
          step={10}
          disabled={disabled}
          value={agreement}
          onChange={(e) => onChange({ ...value, teamAgreement: Number(e.target.value) / 100 })}
        />
        <span className={page.muted} style={{ fontWeight: 400 }}>
          Nur mit Teamrunde: So oft schließen sich Simulierte in Runde 2 der Mehrheit ihres Teams
          an, sonst korrigieren sie sich zur richtigen Antwort.
        </span>
      </label>
    </section>
  )
}

function TestStage({
  active,
  sim,
  onBack,
  onRestart,
}: {
  active: Active
  sim: Simulation
  onBack(): void
  onRestart(): void
}) {
  const { run } = active
  const [game, setGame] = useState<GameRow | null>(null)
  const [target, setTarget] = useState(0)
  // Auswahl folgt der laufenden Frage (z. B. um sie neu zu starten)
  const [shownIndex, setShownIndex] = useState(-1)
  if (game && game.currentIndex !== shownIndex) {
    setShownIndex(game.currentIndex)
    setTarget(Math.max(0, game.currentIndex))
  }
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    void run.game().then((g) => alive && setGame(g))
    const unsub = run.server.host.subscribeGame(run.gameId, (g) => alive && setGame(g))
    return () => {
      alive = false
      unsub()
    }
  }, [run])

  const paused = game ? run.paused : false
  const canPause = game?.status === 'question' && (paused || game.phaseEndsAt !== null)

  async function jump() {
    setProblem(null)
    try {
      await run.jumpTo(target)
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <div className={styles.run}>
      <div className={styles.bar}>
        <Button tone="paper" onClick={onBack}>
          ← Einstellungen
        </Button>
        <Button tone="paper" onClick={onRestart}>
          Neu starten
        </Button>
        <span className={styles.jump}>
          <label htmlFor="test-jump">Frage</label>
          <select
            id="test-jump"
            className={styles.select}
            value={target}
            onChange={(e) => setTarget(Number(e.target.value))}
          >
            {run.questions.map((q, i) => (
              <option key={q.id} value={i}>
                {i + 1} · {getLogicFor(q).label}
              </option>
            ))}
          </select>
          <Button tone="paper" disabled={game?.status === 'finished'} onClick={() => void jump()}>
            Springen
          </Button>
        </span>
        <Button
          tone={paused ? 'yellow' : 'paper'}
          disabled={!canPause}
          onClick={() => (paused ? run.resume() : run.pause())}
        >
          {paused ? 'Zeit fortsetzen' : 'Zeit anhalten'}
        </Button>
        <span className={styles.spacer} />
        <span className={styles.status} aria-live="polite">
          {paused && <strong>Zeit angehalten · </strong>}
          {sim.simulated} simulierte Mitspieler · Trefferquote {Math.round(sim.hitRate * 100)} %
          {active.settings.teamRound && active.setup.mode === 'team'
            ? ` · Einigung im Team ${Math.round(sim.teamAgreement * 100)} %`
            : ''}
        </span>
        {problem && (
          <span role="alert" className={styles.status}>
            {problem}
          </span>
        )}
      </div>
      <div className={styles.stage}>
        <div className={styles.column}>
          <p className={styles.label}>Beamer</p>
          <ScaledFrame src={frameUrl('host', active.key)} title="Beamer (Test)" {...BEAMER} />
        </div>
        <div className={styles.column}>
          <p className={styles.label}>Dein Handy</p>
          <ScaledFrame src={frameUrl('player', active.key)} title="Handy (Test)" {...PHONE} />
        </div>
      </div>
    </div>
  )
}
