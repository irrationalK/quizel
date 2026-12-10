/**
 * Vorschau einer Frage für den Editor (#/preview?view=beamer|phone), läuft im iframe.
 * Bekommt den Stand per postMessage vom Editor (gleiche Herkunft) und zeigt
 * die echten Beamer- bzw. Handy-Ansichten mit einem Beispiel-Spielstand.
 */
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import layout from '../../app/Layout.module.css'
import type { AnswerRow, PlayerRow } from '../../core/backend'
import { gradeAnswers } from '../../core/hostFlow'
import type { Question } from '../../core/quizSchema'
import { resolveSettings } from '../../core/settings'
import { MathText } from '../../math/MathText'
import { QuestionPlay, RevealPlay } from '../../player/play/PhaseViews'
import play from '../../player/play/Play.module.css'
import { getLogicFor } from '../../questions/logicRegistry'
import { Button, Card, Logo } from '../../ui'
import { FitStage } from '../game/FitStage'
import hg from '../game/HostGame.module.css'
import { QuestionView, RevealStage } from '../game/PhaseViews'
import { isPreviewState, PREVIEW_READY, type PreviewState } from './protocol'
import styles from './Preview.module.css'
import { previewGame, SAMPLE_PLAYERS } from './sampleReveal'

export function PreviewPage() {
  const [params] = useSearchParams()
  const view = params.get('view') === 'phone' ? 'phone' : 'beamer'
  const [state, setState] = useState<PreviewState | null>(null)

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || !isPreviewState(e.data)) return
      setState(e.data)
    }
    window.addEventListener('message', onMessage)
    window.parent?.postMessage({ kind: PREVIEW_READY, view }, window.location.origin)
    return () => window.removeEventListener('message', onMessage)
  }, [view])

  if (!state) return <p className={styles.empty}>Vorschau wird geladen …</p>
  if (!state.question) {
    return (
      <div className={view === 'beamer' ? `beamer ${styles.problemBeamer}` : styles.problemPhone}>
        <Card tone="red-soft">
          <strong>Die Frage ist noch unvollständig.</strong>
          {state.error && <p>{state.error}</p>}
        </Card>
      </div>
    )
  }
  return view === 'beamer' ? (
    <BeamerPreview state={state} question={state.question} />
  ) : (
    <PhonePreview state={state} question={state.question} />
  )
}

function BeamerPreview({ state, question }: { state: PreviewState; question: Question }) {
  const hasAnswer = getLogicFor(question).hasAnswer
  const status = hasAnswer ? state.phase : 'question'
  const game = useMemo(
    () =>
      previewGame(question, {
        index: state.index,
        count: state.count,
        title: state.title,
        settings: state.settings,
        status,
      }),
    [question, state.index, state.count, state.title, state.settings, status],
  )
  const pq = game.publicQuestion!
  return (
    <div className={`beamer ${hg.stage}`}>
      <header className={hg.top}>
        <span className={hg.topLeft}>
          <Logo />
          <span className={hg.title}>{state.title || 'Ohne Titel'}</span>
        </span>
        <span className={hg.topRight}>
          <span className={hg.counter}>
            Frage {state.index + 1} / {state.count}
          </span>
          <span className={hg.smallPin}>PIN 000 000</span>
        </span>
      </header>
      <main className={hg.main}>
        {status === 'reveal' ? (
          <FitStage>
            <RevealStage game={game} question={pq} />
          </FitStage>
        ) : (
          <QuestionView
            game={game}
            question={pq}
            answerCount={status === 'closed' ? SAMPLE_PLAYERS : 17}
            playerCount={SAMPLE_PLAYERS}
            offsetMs={0}
          />
        )}
      </main>
      <footer className={hg.controls} aria-hidden="true" inert>
        <span className={hg.hint}>Vorschau mit {SAMPLE_PLAYERS} Beispiel-Antworten</span>
        <Button size="lg" tabIndex={-1}>
          {status === 'question' ? (hasAnswer ? 'Zeit beenden' : 'Weiter') : 'Weiter'}
        </Button>
      </footer>
    </div>
  )
}

const ME: PlayerRow = {
  id: 'ich',
  gameId: 'vorschau',
  nickname: 'Vorschau',
  avatar: null,
  teamId: null,
  score: 0,
  kicked: false,
  joinedAt: new Date(0).toISOString(),
}

function PhonePreview({ state, question }: { state: PreviewState; question: Question }) {
  const logic = getLogicFor(question)
  const settings = useMemo(() => resolveSettings(state.settings), [state.settings])
  // eigene Antwort gilt nur für genau diesen Stand der Frage
  const key = JSON.stringify(question)
  const [mine, setMine] = useState<{ key: string; answer: AnswerRow } | null>(null)
  const answer = mine?.key === key ? mine.answer : null
  const showReveal = logic.hasAnswer && (answer !== null || state.phase === 'reveal')
  const game = useMemo(
    () =>
      previewGame(question, {
        index: state.index,
        count: state.count,
        title: state.title,
        settings: state.settings,
        status: showReveal ? 'reveal' : 'question',
      }),
    [question, state.index, state.count, state.title, state.settings, showReveal],
  )
  const pq = game.publicQuestion!

  function submit(payload: unknown) {
    const row: AnswerRow = {
      id: 'ich',
      playerId: ME.id,
      questionIndex: state.index,
      round: 1,
      payload,
      confidence: null,
      responseMs: 0,
      correctness: null,
      points: null,
      feedback: null,
      autoSubmitted: false,
    }
    const [result] = gradeAnswers(question, [row], settings, logic)
    setMine({
      key,
      answer: {
        ...row,
        correctness: result.correctness,
        points: result.points,
        feedback: result.feedback,
      },
    })
  }

  return (
    <div className={layout.shell}>
      <header className={layout.header}>
        <Logo />
      </header>
      <main className={layout.main}>
        <div className={play.shell}>
          <div className={play.top}>
            <span className={play.me}>Vorschau</span>
            <span>
              Frage {state.index + 1} / {state.count}
            </span>
          </div>
          {!logic.hasAnswer ? (
            <>
              {state.settings.showQuestionOnDevice !== false && (
                <MathText block text={pq.prompt} className={play.prompt} />
              )}
              <p className={play.muted}>Schau zum Beamer – gleich geht’s weiter.</p>
            </>
          ) : showReveal ? (
            <>
              <RevealPlay
                game={game}
                question={pq}
                answer={answer ?? correctSample(question, state.index)}
                settings={settings}
              />
              <p className={styles.note}>
                {answer
                  ? 'So sieht deine Antwort bei der Auflösung aus.'
                  : 'Beispiel mit einer richtigen Antwort. Beantworte die Frage selbst, um deine Antwort zu prüfen.'}
              </p>
              {answer && (
                <Button tone="paper" block onClick={() => setMine(null)}>
                  Nochmal beantworten
                </Button>
              )}
            </>
          ) : (
            <QuestionPlay
              game={game}
              question={pq}
              me={ME}
              settings={settings}
              offsetMs={0}
              submitting={false}
              notice={null}
              onSubmit={submit}
            />
          )}
        </div>
      </main>
    </div>
  )
}

function correctSample(question: Question, index: number): AnswerRow {
  const logic = getLogicFor(question)
  const payload = logic.sampleAnswer(question, true, () => 0.5)
  const check = logic.check(question, payload)
  return {
    id: 'beispiel',
    playerId: ME.id,
    questionIndex: index,
    round: 1,
    payload,
    confidence: null,
    responseMs: 0,
    correctness: check.correctness,
    points: question.points ?? 1000,
    feedback: check.feedback ?? null,
    autoSubmitted: false,
  }
}
