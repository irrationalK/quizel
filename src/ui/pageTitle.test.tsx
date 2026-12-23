import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { usePageTitle, useRouteTitle } from './pageTitle'

function Page({ name }: { name?: string }) {
  usePageTitle(name)
  return null
}

function App({ path, name }: { path: string; name?: string }) {
  useRouteTitle(path, (p) => (p === '/' ? null : p.slice(1)), 'Quizel')
  return <Page key={path} name={name} />
}

it('Titel aus der Adresse, die Seite verfeinert ihn', () => {
  const { rerender } = render(<App path="/" />)
  expect(document.title).toBe('Quizel')
  rerender(<App path="/Auswertung" />)
  expect(document.title).toBe('Auswertung – Quizel')
  rerender(<App path="/Auswertung" name="Auswertung: Funktionen" />)
  expect(document.title).toBe('Auswertung: Funktionen – Quizel')
  // neue Adresse, Name sofort da: die Seite gewinnt
  rerender(<App path="/Beamer" name="Beamer: Brüche" />)
  expect(document.title).toBe('Beamer: Brüche – Quizel')
  rerender(<App path="/" />)
  expect(document.title).toBe('Quizel')
})
