/**
 * Testseite für den Durchlauf-Test (tests/e2e), nur im Entwicklungsserver:
 * Das Spiel läuft über den LocalGameServer im Speicher – ohne Datenbank.
 * Die Hauptseite hält den Server und bettet Beamer und Handys als iframes ein,
 * damit jede Ansicht ihre eigene Fenstergröße (Breakpoints) hat.
 */
import '@fontsource/lexend/400.css'
import '@fontsource/lexend/500.css'
import '@fontsource/lexend/700.css'
import '@fontsource/lexend/800.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/jetbrains-mono/700.css'
import '../styles/global.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { parseQuizFile, type Question } from '../core/quizSchema'
import { HostGame } from '../host/game/HostGamePage'
import { LocalGameServer } from '../lib/localBackend'
import { JoinGame } from '../player/JoinPage'
import { PlayGame } from '../player/play/PlayPage'
import { defaultTeam } from '../core/teams'
import allTypes from '../../quizzes/examples/alle-aufgabentypen.json'
import basics from '../../quizzes/examples/grundversion-mc-truefalse.json'
import tour from '../../quizzes/examples/mathe-rundgang.json'

/**
 * ?quiz=grundversion: kurzes Quiz (MC und Richtig/Falsch), ?quiz=rundgang: Schaufenster-Quiz,
 * sonst alle Aufgabentypen
 */
const QUIZZES: Record<string, unknown> = { grundversion: basics, rundgang: tour }

export type E2EContext = {
  server: LocalGameServer
  questions: Question[]
  gameId: string
  pin: string
}

declare global {
  interface Window {
    __quizelE2E?: E2EContext
  }
}

const HOST = { width: 1280, height: 720 }
const PHONE = { width: 390, height: 844 }

const params = new URLSearchParams(location.search)
const root = createRoot(document.getElementById('root')!)

function render(node: React.ReactNode) {
  root.render(<StrictMode>{node}</StrictMode>)
}

async function shell() {
  const parsed = parseQuizFile(QUIZZES[params.get('quiz') ?? ''] ?? allTypes)
  if (!parsed.ok) throw new Error(parsed.errors.join('\n'))
  const quiz = parsed.value
  const server = new LocalGameServer()
  const quizId = server.addQuiz(quiz.title, quiz.questions.length)
  const overrides = JSON.parse(params.get('settings') ?? '{}') as Record<string, unknown>
  // ?teams=2: Teamspiel mit den ersten Standard-Teams
  const teams = Number(params.get('teams') ?? 0)
  const { gameId, pin } = await server.host.createGame(
    quizId,
    { ...quiz.settings, ...overrides },
    teams > 0
      ? { mode: 'team', teams: Array.from({ length: teams }, (_, i) => defaultTeam(i)) }
      : undefined,
  )
  window.__quizelE2E = { server, questions: quiz.questions, gameId, pin }
  const phones = Number(params.get('phones') ?? 3)
  render(
    <div style={{ display: 'flex', gap: 8, padding: 8, alignItems: 'flex-start' }}>
      <iframe id="host" title="Beamer" src="?role=host" {...HOST} />
      {Array.from({ length: phones }, (_, i) => (
        <iframe
          key={i}
          id={`phone${i + 1}`}
          title={`Handy ${i + 1}`}
          src={`?role=player&uid=u${i + 1}`}
          {...PHONE}
        />
      ))}
    </div>,
  )
}

function context(): E2EContext {
  const ctx = window.parent.__quizelE2E
  if (!ctx) throw new Error('Testseite ohne Hauptseite geöffnet')
  return ctx
}

const role = params.get('role')
if (role === 'host') {
  const ctx = context()
  render(
    <MemoryRouter>
      <HostGame
        backend={ctx.server.host}
        gameId={ctx.gameId}
        loadQuestions={async () => ctx.questions}
        offsetMs={0}
      />
    </MemoryRouter>,
  )
} else if (role === 'player') {
  const ctx = context()
  const backend = ctx.server.player(params.get('uid') ?? 'u1')
  render(
    <MemoryRouter initialEntries={[`/join/${ctx.pin}`]}>
      <Routes>
        <Route path="/join/:pin" element={<JoinGame backend={backend} pin={ctx.pin} />} />
        <Route
          path="/play/:gameId"
          element={<PlayGame backend={backend} gameId={ctx.gameId} offsetMs={0} />}
        />
      </Routes>
    </MemoryRouter>,
  )
} else {
  void shell()
}
