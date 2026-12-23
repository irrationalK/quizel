import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AnswerRow, GameRow, PlayerRow } from '../../core/backend'
import type { BaseQuestion } from '../../core/types'
import type { GameResultData, PastGame } from '../../lib/gameResults'
import { GamesPage } from '../games/GamesPage'
import { ResultsView } from './ResultsView'
import { answerConfirm } from '../../test/confirm'

const questions = [
  {
    id: 'q1',
    type: 'mc',
    prompt: 'Grenzverhalten?',
    tags: ['Grenzverhalten'],
    multi: false,
    options: [
      { id: 'a', text: 'plus', correct: false, feedback: 'Vorzeichen beachten.' },
      { id: 'b', text: 'minus', correct: true },
    ],
  },
  { id: 'q2', type: 'truefalse', prompt: 'Symmetrisch?', tags: ['Symmetrie'], correct: true },
] as unknown as BaseQuestion[]

const game: GameRow = {
  id: 'g1',
  pin: '123456',
  quizId: 'quiz',
  quizTitle: 'Funktionen',
  mode: 'single',
  settings: {},
  status: 'finished',
  currentIndex: 1,
  round: 1,
  questionCount: 2,
  publicQuestion: null,
  reveal: null,
  distribution: null,
  leaderboard: null,
  phaseStartedAt: null,
  phaseEndsAt: null,
  createdAt: '2026-12-09T08:00:00Z',
}

const player = (id: string, nickname: string, score: number): PlayerRow => ({
  id,
  gameId: 'g1',
  nickname,
  avatar: null,
  teamId: null,
  score,
  kicked: false,
  joinedAt: '',
})

let n = 0
const answer = (
  playerId: string,
  questionIndex: number,
  payload: unknown,
  correctness: number,
  feedback: string | null = null,
): AnswerRow => ({
  id: `a${++n}`,
  playerId,
  questionIndex,
  round: 1,
  payload,
  confidence: null,
  responseMs: 3000,
  correctness,
  points: correctness * 1000,
  feedback,
  autoSubmitted: false,
})

function data(settings: GameRow['settings'] = {}): GameResultData {
  return {
    game: { ...game, settings },
    expiresAt: '2026-12-23T08:00:00Z',
    questions,
    players: [player('p1', 'Anna', 2000), player('p2', 'Ben', 0)],
    teams: [],
    answers: [
      answer('p1', 0, { selected: ['b'] }, 1),
      answer('p2', 0, { selected: ['a'] }, 0, 'Vorzeichen beachten.'),
      answer('p1', 1, { value: true }, 1),
    ],
  }
}

function renderView(d: GameResultData, onDelete?: () => void) {
  return render(
    <MemoryRouter>
      <ResultsView data={d} onDelete={onDelete} now={new Date('2026-12-10T08:00:00Z')} />
    </MemoryRouter>,
  )
}

afterEach(() => vi.restoreAllMocks())

const openTab = (name: string) => fireEvent.click(screen.getByRole('radio', { name }))
/** Eintrag in einem Menü wählen */
function choose(menu: string, item: string) {
  fireEvent.click(screen.getByRole('button', { name: menu }))
  fireEvent.click(screen.getByRole('menuitem', { name: item }))
}

describe('ResultsView', () => {
  it('zeigt Themen, Fragen, häufigsten Fehler und Personen', () => {
    renderView(data())
    expect(screen.getByRole('heading', { level: 1, name: 'Funktionen' })).toBeTruthy()
    const meta = screen.getByText(/2 Personen/)
    expect(meta.textContent).toMatch(/50\s% richtig/)
    expect(meta.textContent).toContain('wird in 13 Tagen gelöscht')
    // Personen zuerst
    const table = screen.getByRole('table', { name: 'Ergebnisse je Person' })
    const ben = within(table).getByRole('row', { name: /Ben/ })
    expect(within(ben).getByLabelText(/falsch/)).toBeTruthy()
    expect(within(ben).getByTitle('keine Antwort')).toBeTruthy()
    expect(within(table).getByRole('row', { name: /Anna/ }).textContent).toMatch(/2\.000100\s%/)
    // Themen: Symmetrie 50 %, Grenzverhalten 50 % → teilweise
    openTab('Themen')
    expect(screen.getAllByText('teilweise').length).toBe(2)
    expect(screen.queryByRole('table')).toBeNull()
    openTab('Fragen')
    expect(screen.getByText(/Häufigster Fehler \(1×\)/)).toBeTruthy()
    expect(screen.getAllByText('Vorzeichen beachten.').length).toBeGreaterThan(0)
  })

  it('volle Anonymität: keine Einzelzeilen, kein CSV je Person', () => {
    renderView(data({ anonymity: 'full', scoring: false }))
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.queryByText('Anna')).toBeNull()
    expect(screen.queryByRole('radio', { name: 'Personen' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'CSV herunterladen' })).toBeNull()
    expect(screen.getByRole('button', { name: 'CSV Übersicht' })).toBeTruthy()
    expect(screen.getByText(/keine Auswertung je Person/)).toBeTruthy()
  })

  it('CSV-Export lädt eine Datei mit BOM herunter', async () => {
    let blob: Blob | null = null
    const create = vi.fn((b: Blob) => {
      blob = b
      return 'blob:x'
    })
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: () => undefined })
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    renderView(data())
    choose('CSV herunterladen', 'CSV je Person')
    expect(click).toHaveBeenCalled()
    const bytes = new Uint8Array(await blob!.arrayBuffer())
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
    const text = new TextDecoder().decode(bytes)
    expect(text).toContain('Spitzname;Team;Punkte')
    expect(text).toContain('Anna')
  })

  it('Teamrunde und Sicherheitsabfrage: Runden im Vergleich, Wechsel je Team, Matrix', () => {
    const team = {
      id: 't1',
      gameId: 'g1',
      name: 'Füchse',
      color: null,
      icon: null,
      sort: 0,
      score: 0,
    }
    const d = data({ teamRound: true, confidence: 'ask' })
    d.game = { ...d.game, mode: 'team' }
    d.teams = [team]
    d.players = d.players.map((p) => ({ ...p, teamId: 't1' }))
    d.answers = [
      { ...answer('p1', 0, { selected: ['b'] }, 1), points: 0, confidence: 1 },
      {
        ...answer('p2', 0, { selected: ['a'] }, 0, 'Vorzeichen beachten.'),
        points: 0,
        confidence: 1,
      },
      { ...answer('p1', 0, { selected: ['b'] }, 1), round: 2 },
      { ...answer('p2', 0, { selected: ['b'] }, 1), round: 2 },
    ]
    renderView(d)
    // Zelle von Ben: Runde 1 falsch (sicher), Runde 2 richtig
    expect(
      screen.getByLabelText('Runde 1: falsch · sicher · Runde 2: richtig · 1.000 Punkte · 3 s')
        .textContent,
    ).toBe('✗!→✓')
    openTab('Themen')
    expect(
      screen.getByRole('heading', { name: 'Diagnose nach Themen (Runde 1, allein)' }),
    ).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Teamrunde: Wechsel je Team' })).toBeTruthy()
    const matrix = screen.getByRole('table', { name: 'Ergebnis und Sicherheit' })
    expect(within(matrix).getAllByRole('row')).toHaveLength(4)
    openTab('Fragen')
    expect(screen.getByText(/1 verbessert/)).toBeTruthy()
    expect(screen.getByText(/1× falsch, aber sicher/)).toBeTruthy()
  })

  it('Löschen ruft onDelete', () => {
    const onDelete = vi.fn()
    renderView(data(), onDelete)
    choose('Weitere Aktionen', 'Löschen')
    expect(onDelete).toHaveBeenCalled()
  })
})

describe('GamesPage', () => {
  const past: PastGame = {
    id: 'g1',
    quizTitle: 'Funktionen',
    mode: 'team',
    status: 'finished',
    settings: { anonymity: 'beamer' },
    questionCount: 2,
    players: 5,
    createdAt: '2026-12-09T08:00:00Z',
    expiresAt: '2026-12-23T08:00:00Z',
  }

  it('listet Spiele und löscht nach Rückfrage', async () => {
    const api = {
      listGames: vi.fn(async () => [past]),
      deleteGame: vi.fn(async () => undefined),
    }
    render(
      <MemoryRouter>
        <GamesPage api={api} now={new Date('2026-12-10T08:00:00Z')} />
      </MemoryRouter>,
    )
    const link = await screen.findByRole('link', { name: 'Funktionen' })
    expect(link.getAttribute('href')).toBe('/host/game/g1/results')
    expect(screen.getByText('noch 13 Tage')).toBeTruthy()
    expect(screen.getByText(/Teamspiel · 5 Personen · 2 Fragen/)).toBeTruthy()
    expect(screen.getByText('anonym')).toBeTruthy()
    api.listGames.mockResolvedValueOnce([])
    choose('Aktionen für „Funktionen“', 'Löschen')
    await answerConfirm('Spiel „Funktionen“ löschen?', 'Löschen')
    await waitFor(() => expect(api.deleteGame).toHaveBeenCalledWith('g1'))
    expect(await screen.findByText('Noch keine Spiele.')).toBeTruthy()
  })
})
