import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { TeamPreset } from '../../core/teams'
import { GameSetupPage } from './GameSetupPage'

const createGame = vi.fn(async (..._args: unknown[]) => ({ gameId: 'g1', pin: '123456' }))
const presets: TeamPreset[] = [
  {
    id: 'p1',
    name: 'EF Mathe',
    updatedAt: '',
    teams: [
      { name: 'Rot', color: 'red', icon: 'fox', members: ['AB', 'CD'] },
      { name: 'Blau', color: 'blue', icon: 'whale', members: ['EF'] },
    ],
  },
]

vi.mock('../../lib/quizzes', () => ({
  getQuiz: async () => ({
    id: 'quiz1',
    title: 'Testquiz',
    tags: [],
    settings: {},
    questions: [
      { id: 'q', type: 'truefalse', prompt: 'x', correct: true },
      { id: 'q2', type: 'truefalse', prompt: 'Zweite $x^2$ Aussage', correct: false },
    ],
    updatedAt: '',
  }),
}))
vi.mock('../../lib/teamPresets', () => ({ listTeamPresets: async () => presets }))
vi.mock('../../lib/courseLists', () => ({
  listCourseLists: async () => [
    { id: 'c1', name: 'EF Mathe', members: ['Carl G.', 'Albert E.', 'Alan T.'], updatedAt: '' },
  ],
}))
vi.mock('../../lib/gameBackend', () => ({ createHostBackend: () => ({ createGame }) }))

function renderPage() {
  render(
    <MemoryRouter initialEntries={['/host/quiz/quiz1/start']}>
      <Routes>
        <Route path="/host/quiz/:id/start" element={<GameSetupPage />} />
        <Route path="/host/game/:id" element={<p>Spielseite</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('Spiel einrichten', () => {
  beforeEach(() => createGame.mockClear())

  it('Einzelspiel wie bisher', async () => {
    renderPage()
    fireEvent.click(await screen.findByRole('button', { name: 'Spiel erstellen' }))
    await screen.findByText('Spielseite')
    expect(createGame).toHaveBeenCalledWith(
      'quiz1',
      expect.objectContaining({ nicknameMode: 'free' }),
      { mode: 'single' },
    )
  })

  it('Beginnen bei einer späteren Frage', async () => {
    renderPage()
    const select = await screen.findByRole('combobox', { name: /Beginnen bei Frage/ })
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['1. x', '2. Zweite x^2 Aussage'])
    fireEvent.change(select, { target: { value: '1' } })
    fireEvent.click(screen.getByRole('button', { name: 'Spiel erstellen' }))
    await screen.findByText('Spielseite')
    expect(createGame).toHaveBeenCalledWith('quiz1', expect.objectContaining({ startIndex: 1 }), {
      mode: 'single',
    })
  })

  it('Teams mit eigener Auswahl, Name und Tier änderbar', async () => {
    renderPage()
    fireEvent.click(await screen.findByLabelText('Teams'))
    expect(screen.getAllByRole('textbox', { name: /Name von Team/ })).toHaveLength(4)
    fireEvent.click(screen.getByRole('button', { name: 'Team 4 entfernen' }))
    fireEvent.click(screen.getByRole('button', { name: 'Team 3 entfernen' }))
    // Tier von Team 2 wechseln: Standardname wechselt mit
    fireEvent.click(screen.getByRole('button', { name: /Tier ändern \(jetzt: Wal\)/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Pinguin' }))
    fireEvent.change(screen.getByRole('textbox', { name: 'Name von Team 1' }), {
      target: { value: 'Rote' },
    })
    fireEvent.click(
      within(screen.getByRole('radiogroup', { name: 'Farbe von Team 1' })).getByRole('radio', {
        name: 'Grün',
      }),
    )
    fireEvent.click(screen.getByLabelText('zufällig beim Beitreten'))
    fireEvent.click(screen.getByLabelText('Summe'))
    fireEvent.click(screen.getByRole('button', { name: 'Spiel erstellen' }))
    await screen.findByText('Spielseite')
    expect(createGame).toHaveBeenCalledWith(
      'quiz1',
      expect.objectContaining({ teamAssignment: 'random', teamScoring: 'sum' }),
      {
        mode: 'team',
        teams: [
          { name: 'Rote', color: 'green', icon: 'fox' },
          { name: 'Pinguine', color: 'blue', icon: 'penguin' },
        ],
      },
    )
  })

  it('Team-Liste: ohne Auswahl Hinweis, danach Teams mit Kürzeln', async () => {
    renderPage()
    fireEvent.click(await screen.findByLabelText('Teams'))
    fireEvent.click(screen.getByLabelText('nach Team-Liste'))
    const select = await screen.findByRole('combobox', { name: 'Team-Liste' })
    // eine einzige Liste wird automatisch gewählt
    await waitFor(() => expect((select as HTMLSelectElement).value).toBe('p1'))
    fireEvent.change(select, { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Spiel erstellen' }))
    expect(await screen.findByText('Bitte wähle eine Team-Liste.')).toBeTruthy()
    expect(createGame).not.toHaveBeenCalled()

    fireEvent.change(select, { target: { value: 'p1' } })
    expect(screen.getByText('Bei Team-Listen ist der Spitzname das Kürzel.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Spiel erstellen' }))
    await screen.findByText('Spielseite')
    expect(createGame).toHaveBeenCalledWith(
      'quiz1',
      expect.objectContaining({ teamAssignment: 'roster', nicknameMode: 'roster' }),
      {
        mode: 'team',
        teams: [
          { name: 'Rot', color: 'red', icon: 'fox', members: ['AB', 'CD'] },
          { name: 'Blau', color: 'blue', icon: 'whale', members: ['EF'] },
        ],
      },
    )
  })

  it('Teamspiel mit Kursliste: Teams erst in der Lobby verteilen', async () => {
    renderPage()
    fireEvent.click(await screen.findByLabelText('Teams'))
    fireEvent.click(screen.getByLabelText('in der Lobby'))
    fireEvent.click(screen.getByLabelText('aus Kursliste'))
    expect(await screen.findByText('Kursliste EF Mathe')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Spiel erstellen' }))
    await screen.findByText('Spielseite')
    expect(createGame).toHaveBeenCalledWith(
      'quiz1',
      expect.objectContaining({ teamAssignment: 'manual', nicknameMode: 'roster' }),
      expect.objectContaining({ mode: 'team', codes: ['Alan T.', 'Albert E.', 'Carl G.'] }),
    )
  })

  it('Einzelspiel mit Kursliste', async () => {
    renderPage()
    fireEvent.click(await screen.findByLabelText('aus Kursliste'))
    await waitFor(() =>
      expect((screen.getByRole('combobox', { name: 'Kursliste' }) as HTMLSelectElement).value).toBe(
        'c1',
      ),
    )
    // Zusammenfassung nennt die Kursliste
    expect(screen.getByText('Kursliste EF Mathe')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Spiel erstellen' }))
    await screen.findByText('Spielseite')
    expect(createGame).toHaveBeenCalledWith(
      'quiz1',
      expect.objectContaining({ nicknameMode: 'roster' }),
      { mode: 'single', codes: ['Alan T.', 'Albert E.', 'Carl G.'] },
    )
  })

  it('Rangliste nur bei Punkten, weitere Einstellungen zählen Änderungen', async () => {
    renderPage()
    expect(await screen.findByRole('group', { name: 'Rangliste zeigen' })).toBeTruthy()
    fireEvent.click(screen.getByRole('switch', { name: /Punkte vergeben/ }))
    expect(screen.queryByRole('group', { name: 'Rangliste zeigen' })).toBeNull()
    expect(screen.queryByText(/geändert/)).toBeNull()
    fireEvent.click(screen.getByRole('switch', { name: /Sicherheitsabfrage/ }))
    expect(screen.getByText('1 geändert')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Spiel erstellen' }))
    await screen.findByText('Spielseite')
    expect(createGame).toHaveBeenCalledWith(
      'quiz1',
      expect.objectContaining({ scoring: false, confidence: 'ask' }),
      { mode: 'single' },
    )
  })
})
