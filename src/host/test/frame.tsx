/**
 * Rahmen des Testmodus (testmode.html?role=host|player): Beamer bzw. Handy.
 * Das Spiel liegt im LocalGameServer der Editorseite (window.parent), nichts geht an die Datenbank.
 */
import '@fontsource/lexend/400.css'
import '@fontsource/lexend/500.css'
import '@fontsource/lexend/700.css'
import '@fontsource/lexend/800.css'
import '@fontsource/jetbrains-mono/500.css'
import '@fontsource/jetbrains-mono/700.css'
import '../../styles/global.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { JoinGame } from '../../player/JoinPage'
import { PlayGame } from '../../player/play/PlayPage'
import layout from '../../app/Layout.module.css'
import { Logo } from '../../ui'
import { HostGame } from '../game/HostGamePage'
import { TEST_CONTEXT_KEY, type TestFrameWindow } from './frameContext'

const root = createRoot(document.getElementById('root')!)
const params = new URLSearchParams(location.search)
const ctx = (window.parent as TestFrameWindow)[TEST_CONTEXT_KEY]

if (!ctx) {
  root.render(<p style={{ padding: 16 }}>Der Testmodus startet im Editor.</p>)
} else if (params.get('role') === 'host') {
  root.render(
    <StrictMode>
      <MemoryRouter>
        <HostGame
          backend={ctx.server.host}
          gameId={ctx.gameId}
          loadQuestions={async () => ctx.questions}
          offsetMs={0}
        />
      </MemoryRouter>
    </StrictMode>,
  )
} else {
  const backend = ctx.server.player(params.get('uid') ?? 'me')
  root.render(
    <StrictMode>
      <MemoryRouter initialEntries={[`/join/${ctx.pin}`]}>
        {/* wie das App-Layout am Handy: Logo oben, Seitenränder */}
        <div className={layout.shell}>
          <header className={layout.header}>
            <Logo />
          </header>
          <main className={layout.main}>
            <Routes>
              <Route path="/join/:pin" element={<JoinGame backend={backend} pin={ctx.pin} />} />
              <Route
                path="/play/:gameId"
                element={<PlayGame backend={backend} gameId={ctx.gameId} offsetMs={0} />}
              />
            </Routes>
          </main>
        </div>
      </MemoryRouter>
    </StrictMode>,
  )
}
