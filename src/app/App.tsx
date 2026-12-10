import { lazy, Suspense, type ReactNode } from 'react'
import { HashRouter, Route, Routes } from 'react-router-dom'
import { LoginPage } from '../host/LoginPage'
import { NewPasswordPage } from '../host/NewPasswordPage'
import { HomePage } from '../player/HomePage'
import { JoinPage } from '../player/JoinPage'
import { AuthProvider } from './auth/AuthProvider'
import { RequireTeacher } from './auth/RequireTeacher'
import { Layout } from './Layout'
import { NotFoundPage } from './NotFoundPage'
import page from './Page.module.css'

// Seiten der Lehrkraft erst bei Bedarf laden – SuS-Handys laden so weniger
const HostLibraryPage = lazy(() =>
  import('../host/HostLibraryPage').then((m) => ({ default: m.HostLibraryPage })),
)
const GameSetupPage = lazy(() =>
  import('../host/setup/GameSetupPage').then((m) => ({ default: m.GameSetupPage })),
)
const HostGamePage = lazy(() =>
  import('../host/game/HostGamePage').then((m) => ({ default: m.HostGamePage })),
)
const PlayPage = lazy(() =>
  import('../player/play/PlayPage').then((m) => ({ default: m.PlayPage })),
)
const TeamPresetsPage = lazy(() =>
  import('../host/teams/TeamPresetsPage').then((m) => ({ default: m.TeamPresetsPage })),
)
const EditorPage = lazy(() =>
  import('../host/editor/EditorPage').then((m) => ({ default: m.EditorPage })),
)
const TestModePage = lazy(() =>
  import('../host/test/TestModePage').then((m) => ({ default: m.TestModePage })),
)
const ResultsPage = lazy(() =>
  import('../host/results/ResultsPage').then((m) => ({ default: m.ResultsPage })),
)
const GamesPage = lazy(() =>
  import('../host/games/GamesPage').then((m) => ({ default: m.GamesPage })),
)
const PreviewPage = lazy(() =>
  import('../host/preview/PreviewPage').then((m) => ({ default: m.PreviewPage })),
)
const StyleguidePage = lazy(() =>
  import('./styleguide/StyleguidePage').then((m) => ({ default: m.StyleguidePage })),
)

function Teacher({ children }: { children: ReactNode }) {
  return (
    <RequireTeacher>
      <Suspense fallback={<p className={page.muted}>Lade …</p>}>{children}</Suspense>
    </RequireTeacher>
  )
}

export function App() {
  return (
    <AuthProvider>
      <HashRouter>
        <AppRoutes />
      </HashRouter>
    </AuthProvider>
  )
}

export function AppRoutes() {
  return (
    <Routes>
      {/* Beamer-Ansicht ohne Kopfzeile, füllt den ganzen Bildschirm */}
      <Route
        path="host/game/:id"
        element={
          <Teacher>
            <HostGamePage />
          </Teacher>
        }
      />
      {/* Testmodus des Editors: Beamer und Handy nebeneinander, ganze Bildschirmbreite */}
      <Route
        path="host/quiz/:id/test"
        element={
          <Teacher>
            <TestModePage />
          </Teacher>
        }
      />
      {/* Vorschau für den Editor (im iframe, Daten per postMessage) */}
      <Route
        path="preview"
        element={
          <Suspense fallback={null}>
            <PreviewPage />
          </Suspense>
        }
      />
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="join/:pin" element={<JoinPage />} />
        <Route
          path="play/:gameId"
          element={
            <Suspense fallback={<p className={page.muted}>Lade Spiel …</p>}>
              <PlayPage />
            </Suspense>
          }
        />
        <Route path="login" element={<LoginPage />} />
        <Route path="login/neues-passwort" element={<NewPasswordPage />} />
        <Route
          path="host"
          element={
            <Teacher>
              <HostLibraryPage />
            </Teacher>
          }
        />
        <Route
          path="host/quiz/:id"
          element={
            <Teacher>
              <EditorPage />
            </Teacher>
          }
        />
        <Route
          path="host/quiz/:id/start"
          element={
            <Teacher>
              <GameSetupPage />
            </Teacher>
          }
        />
        <Route
          path="host/game/:id/results"
          element={
            <Teacher>
              <ResultsPage />
            </Teacher>
          }
        />
        <Route
          path="host/games"
          element={
            <Teacher>
              <GamesPage />
            </Teacher>
          }
        />
        <Route
          path="host/teams"
          element={
            <Teacher>
              <TeamPresetsPage />
            </Teacher>
          }
        />
        <Route
          path="styleguide"
          element={
            <Teacher>
              <StyleguidePage />
            </Teacher>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
