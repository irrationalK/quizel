import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { HashRouter, Link, MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { LegalLinks } from '../../app/LegalLinks'
import { useRouteTitle } from '../../ui/pageTitle'
import { errorMessage, type KruemelBackend, type KruemelMe } from '../backend'
import { KruemelContext } from './context'
import { HomePage } from './HomePage'
import styles from './Kruemel.module.css'
import logo from './lernkruemel-logo.webp'
import { RedeemRoute } from './RedeemRoute'
import { WorkPage } from './WorkPage'

type Props = {
  backend: KruemelBackend
  /** Für Tests: Router im Speicher mit Startadresse (statt #/…) */
  initialPath?: string
  /** Für Tests: Uhr */
  now?: () => Date
}

function Router({ initialPath, children }: { initialPath?: string; children: ReactNode }) {
  return initialPath !== undefined ? (
    <MemoryRouter initialEntries={[initialPath]}>{children}</MemoryRouter>
  ) : (
    <HashRouter>{children}</HashRouter>
  )
}

/** Titel des Browser-Tabs; die Hausaufgabe setzt ihren Namen selbst (WorkPage) */
function RouteTitle({ signedIn }: { signedIn: boolean }) {
  const titleFor = (path: string) =>
    path.startsWith('/aufgabe/') ? 'Hausaufgabe' : signedIn ? 'Meine Hausaufgaben' : null
  useRouteTitle(useLocation().pathname, titleFor, 'Lernkrümel')
  return null
}

/** Lernkrümel für SuS (KRUEMEL.md 5): Karte einlösen, Meine Hausaufgaben, Bearbeiten. */
export function KruemelApp({ backend, initialPath, now }: Props) {
  const [me, setMe] = useState<KruemelMe | null | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    backend.me().then(
      (m) => active && setMe((prev) => (prev === undefined ? m : prev)),
      (e: unknown) => active && setError(errorMessage(e)),
    )
    return () => {
      active = false
    }
  }, [backend])

  const value = useMemo(() => ({ backend, me, setMe, error }), [backend, me, error])
  return (
    <KruemelContext.Provider value={value}>
      <Router initialPath={initialPath}>
        <RouteTitle signedIn={!!me} />
        <div className={styles.shell}>
          <header className={styles.header}>
            <Link to="/" className={styles.brand} aria-label="Lernkrümel – Meine Hausaufgaben">
              <img className={styles.brandLogo} src={logo} alt="" width={36} height={36} />
              Lernkrümel
            </Link>
            {me && (
              <span className={styles.who}>
                {me.name}
                <small>{me.course}</small>
              </span>
            )}
          </header>
          <main className={styles.main}>
            <Routes>
              <Route index element={<HomePage now={now} />} />
              <Route path="karte/:code" element={<RedeemRoute />} />
              <Route path="aufgabe/:id" element={<WorkPage now={now} />} />
              <Route path="*" element={<HomePage now={now} />} />
            </Routes>
          </main>
          <footer className={styles.footer}>
            <LegalLinks />
          </footer>
        </div>
      </Router>
    </KruemelContext.Provider>
  )
}
