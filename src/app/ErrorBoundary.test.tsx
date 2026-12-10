import { act, fireEvent, render, screen } from '@testing-library/react'
import { Suspense, lazy } from 'react'
import { Link, MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ErrorBoundary } from './ErrorBoundary'
import { importWithReload, isChunkError, reloadOnce } from './reload'

afterEach(() => {
  sessionStorage.clear()
  vi.restoreAllMocks()
})

function Boom(): never {
  throw new Error('kaputt')
}

function Page({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation()
  return <ErrorBoundary key={pathname}>{children}</ErrorBoundary>
}

describe('Fehlerseite statt weißer Seite', () => {
  it('zeigt einen Hinweis und erholt sich beim Wechsel der Seite', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    render(
      <MemoryRouter initialEntries={['/kaputt']}>
        <Link to="/gut">weiter</Link>
        <Routes>
          <Route
            path="/kaputt"
            element={
              <Page>
                <Boom />
              </Page>
            }
          />
          <Route path="/gut" element={<Page>alles gut</Page>} />
        </Routes>
      </MemoryRouter>,
    )
    expect(screen.getByText('Hoppla – da ist etwas schiefgelaufen')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Neu laden' })).toBeTruthy()
    fireEvent.click(screen.getByText('weiter'))
    expect(screen.getByText('alles gut')).toBeTruthy()
  })

  it('veraltete Version: „Neue Version verfügbar“, wenn schon neu geladen wurde', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    sessionStorage.setItem('quizel-reloaded-at', String(Date.now()))
    const Missing = lazy(() =>
      importWithReload<{ default: () => null }>(() =>
        Promise.reject(new TypeError('Failed to fetch dynamically imported module: /x.js')),
      ),
    )
    render(
      <MemoryRouter>
        <ErrorBoundary>
          <Suspense fallback="Lade …">
            <Missing />
          </Suspense>
        </ErrorBoundary>
      </MemoryRouter>,
    )
    expect(await screen.findByText('Neue Version verfügbar')).toBeTruthy()
  })
})

describe('reloadOnce', () => {
  it('lädt höchstens einmal in kurzer Zeit neu', () => {
    const reload = vi.fn()
    vi.spyOn(window, 'location', 'get').mockReturnValue({ ...window.location, reload })
    expect(reloadOnce(100_000)).toBe(true)
    expect(reloadOnce(110_000)).toBe(false)
    expect(reloadOnce(200_000)).toBe(true)
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('erkennt Ladefehler von Programmteilen', () => {
    expect(isChunkError(new TypeError('Failed to fetch dynamically imported module: x'))).toBe(true)
    expect(isChunkError(new TypeError('Importing a module script failed.'))).toBe(true)
    expect(isChunkError(new Error('kaputt'))).toBe(false)
  })

  it('import ohne Fehler bleibt unverändert', async () => {
    await act(async () => {
      expect(await importWithReload(async () => 42)).toBe(42)
    })
  })
})
