import { lazy, Suspense, type ReactNode } from 'react'
import { HashRouter, Route, Routes, useLocation } from 'react-router-dom'
import { LoginPage } from '../host/LoginPage'
import { NewPasswordPage } from '../host/NewPasswordPage'
import { RegisterPage } from '../host/RegisterPage'
import { HomePage } from '../player/HomePage'
import { JoinPage } from '../player/JoinPage'
import { AuthProvider } from './auth/AuthProvider'
import { RequireTeacher } from './auth/RequireTeacher'
import { Layout } from './Layout'
import { ErrorBoundary } from './ErrorBoundary'
import { NotFoundPage } from './NotFoundPage'
import { Loading } from '../ui'
import { useRouteTitle } from '../ui/pageTitle'
import { importWithReload } from './reload'
import { routeTitle } from './routeTitle'

// Seiten der Lehrkraft erst bei Bedarf laden – SuS-Handys laden so weniger
const HostLibraryPage = lazy(() =>
  importWithReload(() => import('../host/HostLibraryPage')).then((m) => ({
    default: m.HostLibraryPage,
  })),
)
const GameSetupPage = lazy(() =>
  importWithReload(() => import('../host/setup/GameSetupPage')).then((m) => ({
    default: m.GameSetupPage,
  })),
)
const HostGamePage = lazy(() =>
  importWithReload(() => import('../host/game/HostGamePage')).then((m) => ({
    default: m.HostGamePage,
  })),
)
const PlayPage = lazy(() =>
  importWithReload(() => import('../player/play/PlayPage')).then((m) => ({ default: m.PlayPage })),
)
const AccountPage = lazy(() =>
  importWithReload(() => import('../host/AccountPage')).then((m) => ({
    default: m.AccountPage,
  })),
)
const TeamPresetsPage = lazy(() =>
  importWithReload(() => import('../host/teams/TeamPresetsPage')).then((m) => ({
    default: m.TeamPresetsPage,
  })),
)
const EditorPage = lazy(() =>
  importWithReload(() => import('../host/editor/EditorPage')).then((m) => ({
    default: m.EditorPage,
  })),
)
const TestModePage = lazy(() =>
  importWithReload(() => import('../host/test/TestModePage')).then((m) => ({
    default: m.TestModePage,
  })),
)
const ResultsPage = lazy(() =>
  importWithReload(() => import('../host/results/ResultsPage')).then((m) => ({
    default: m.ResultsPage,
  })),
)
const GamesPage = lazy(() =>
  importWithReload(() => import('../host/games/GamesPage')).then((m) => ({ default: m.GamesPage })),
)
const PreviewPage = lazy(() =>
  importWithReload(() => import('../host/preview/PreviewPage')).then((m) => ({
    default: m.PreviewPage,
  })),
)
const AssignPage = lazy(() =>
  importWithReload(() => import('../host/kruemel/AssignPage')).then((m) => ({
    default: m.AssignPage,
  })),
)
const AssignmentsPage = lazy(() =>
  importWithReload(() => import('../host/kruemel/AssignmentsPage')).then((m) => ({
    default: m.AssignmentsPage,
  })),
)
const AssignmentPage = lazy(() =>
  importWithReload(() => import('../host/kruemel/AssignmentPage')).then((m) => ({
    default: m.AssignmentPage,
  })),
)
const AssignmentEditPage = lazy(() =>
  importWithReload(() => import('../host/kruemel/AssignmentEditPage')).then((m) => ({
    default: m.AssignmentEditPage,
  })),
)
const YearPage = lazy(() =>
  importWithReload(() => import('../host/kruemel/YearPage')).then((m) => ({
    default: m.YearPage,
  })),
)
const CardPrintPage = lazy(() =>
  importWithReload(() => import('../host/kruemel/CardPrintPage')).then((m) => ({
    default: m.CardPrintPage,
  })),
)
const StyleguidePage = lazy(() =>
  importWithReload(() => import('./styleguide/StyleguidePage')).then((m) => ({
    default: m.StyleguidePage,
  })),
)

/** Nachgeladene Seite: Ladehinweis und Fehlerseite statt weißer Seite (neu je Adresse) */
function Lazy({
  children,
  fallback,
  home,
}: {
  children: ReactNode
  fallback: ReactNode
  home?: string
}) {
  const { pathname } = useLocation()
  return (
    <ErrorBoundary key={pathname} home={home}>
      <Suspense fallback={fallback}>{children}</Suspense>
    </ErrorBoundary>
  )
}

function Teacher({ children }: { children: ReactNode }) {
  return (
    <RequireTeacher>
      <Lazy fallback={<Loading />} home="/host">
        {children}
      </Lazy>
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
  useRouteTitle(useLocation().pathname, routeTitle, 'Quizel')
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
      {/* Druckansicht der Lernkrümel-Karten, ohne Kopfzeile */}
      <Route
        path="host/karten/:courseListId"
        element={
          <Teacher>
            <CardPrintPage />
          </Teacher>
        }
      />
      {/* Vorschau für den Editor (im iframe, Daten per postMessage) */}
      <Route
        path="preview"
        element={
          <Lazy fallback={null}>
            <PreviewPage />
          </Lazy>
        }
      />
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="join/:pin" element={<JoinPage />} />
        <Route
          path="play/:gameId"
          element={
            <Lazy fallback={<Loading label="Lade Spiel …" />}>
              <PlayPage />
            </Lazy>
          }
        />
        <Route path="login" element={<LoginPage />} />
        <Route path="login/neues-passwort" element={<NewPasswordPage />} />
        <Route path="login/registrieren" element={<RegisterPage />} />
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
          path="host/quiz/:id/hausaufgabe"
          element={
            <Teacher>
              <AssignPage />
            </Teacher>
          }
        />
        <Route
          path="host/hausaufgaben"
          element={
            <Teacher>
              <AssignmentsPage />
            </Teacher>
          }
        />
        <Route
          path="host/hausaufgaben/:id"
          element={
            <Teacher>
              <AssignmentPage />
            </Teacher>
          }
        />
        <Route
          path="host/hausaufgaben/kurs/:courseListId"
          element={
            <Teacher>
              <YearPage />
            </Teacher>
          }
        />
        <Route
          path="host/hausaufgaben/:id/bearbeiten"
          element={
            <Teacher>
              <AssignmentEditPage />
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
          path="host/konto"
          element={
            <Teacher>
              <AccountPage />
            </Teacher>
          }
        />
        {/* Ohne Anmeldung erreichbar: Referenz auch für andere Projekte, keine Nutzerdaten */}
        <Route
          path="styleguide"
          element={
            <Lazy fallback={<Loading />}>
              <StyleguidePage />
            </Lazy>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}
