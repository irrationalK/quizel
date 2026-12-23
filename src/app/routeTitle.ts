import { matchPath } from 'react-router-dom'

/** Titel des Browser-Tabs je Adresse (Reihenfolge: genauere zuerst) */
const TITLES: [pattern: string, title: string][] = [
  ['/join/:pin', 'Beitreten'],
  ['/play/:gameId', 'Mitspielen'],
  ['/login', 'Anmelden'],
  ['/login/registrieren', 'Registrieren'],
  ['/login/neues-passwort', 'Neues Passwort'],
  ['/host', 'Bibliothek'],
  ['/host/quiz/:id', 'Editor'],
  ['/host/quiz/:id/start', 'Spiel einrichten'],
  ['/host/quiz/:id/test', 'Testmodus'],
  ['/host/quiz/:id/hausaufgabe', 'Als Hausaufgabe aufgeben'],
  ['/host/hausaufgaben', 'Hausaufgaben'],
  ['/host/hausaufgaben/:id', 'Hausaufgabe'],
  ['/host/hausaufgaben/:id/bearbeiten', 'Hausaufgabe bearbeiten'],
  ['/host/hausaufgaben/kurs/:courseListId', 'Jahresübersicht'],
  ['/host/karten/:courseListId', 'Lernkrümel-Karten'],
  ['/host/games', 'Auswertungen'],
  ['/host/game/:id', 'Beamer'],
  ['/host/game/:id/results', 'Auswertung'],
  ['/host/teams', 'Kurslisten'],
  ['/host/konto', 'Konto'],
  ['/styleguide', 'Style-Guide'],
]

export function routeTitle(pathname: string): string | null {
  return TITLES.find(([pattern]) => matchPath(pattern, pathname))?.[1] ?? null
}
