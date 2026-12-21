import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PartialSettings } from '../../core/settings'
import { defaultTeam } from '../../core/teams'
import type { BaseQuestion } from '../../core/types'
import { LocalGameServer } from '../../lib/localBackend'
import { HostGame } from './HostGamePage'
import { answerConfirm } from '../../test/confirm'

const questions = [
  { id: 'q1', type: 'truefalse', prompt: 'Eins ist prim.', correct: false },
] as unknown as BaseQuestion[]

async function setup(settings: PartialSettings) {
  const server = new LocalGameServer()
  const quizId = server.addQuiz('Testquiz', 1)
  const { gameId, pin } = await server.host.createGame(quizId, settings, {
    mode: 'team',
    teams: [defaultTeam(0), defaultTeam(1)],
  })
  render(
    <MemoryRouter>
      <HostGame
        backend={server.host}
        gameId={gameId}
        loadQuestions={async () => questions}
        offsetMs={0}
      />
    </MemoryRouter>,
  )
  await screen.findByText('Warte auf Mitspielende …')
  return { server, gameId, pin }
}

const click = (el: HTMLElement) =>
  act(async () => {
    fireEvent.click(el)
  })

afterEach(() => vi.restoreAllMocks())

describe('Lobby im Teammodus', () => {
  it('zeigt Spieler nach Teams; Lehrkraft teilt im Spieler-Dialog zu', async () => {
    const { server, gameId, pin } = await setup({ teamAssignment: 'manual' })
    await act(async () => {
      await server.player('u1').joinGame(pin, 'Anna')
      await server.player('u2').joinGame(pin, 'Ben')
    })
    const none = await screen.findByRole('region', { name: 'ohne Team' })
    expect(within(none).getByText('Anna')).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Team Füchse' })).getByText('noch niemand'))

    // Start fragt nach, solange jemand ohne Team ist
    await click(screen.getByRole('button', { name: 'Start' }))
    const ask = await answerConfirm('Trotzdem starten?', 'Abbrechen')
    expect(ask.textContent).toContain(
      '2 Personen haben noch kein Team und bekommen keine Teampunkte.',
    )
    expect(screen.getByRole('region', { name: 'ohne Team' })).toBeTruthy()

    await click(screen.getByRole('button', { name: 'Spieler' }))
    const dialog = screen.getByRole('dialog', { name: 'Spieler verwalten' })
    const [fox, whale] = await server.host.listTeams(gameId)
    await act(async () => {
      fireEvent.change(within(dialog).getByLabelText('Team von „Anna“'), {
        target: { value: fox.id },
      })
    })
    await act(async () => {
      fireEvent.change(within(dialog).getByLabelText('Team von „Ben“'), {
        target: { value: whale.id },
      })
    })
    await click(within(dialog).getByRole('button', { name: 'Schließen' }))
    expect(
      within(screen.getByRole('region', { name: 'Team Füchse' })).getByText('Anna'),
    ).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Team Wale' })).getByText('Ben')).toBeTruthy()
    // alle zugeteilt: Spalte „ohne Team“ bleibt bei Zuteilung von Hand sichtbar, aber leer
    expect(within(screen.getByRole('region', { name: 'ohne Team' })).getByText('noch niemand'))

    await click(screen.getByRole('button', { name: 'Start' }))
    expect(screen.queryByText('Trotzdem starten?')).toBeNull()
    expect(await screen.findByText('Eins ist prim.')).toBeTruthy()
  })

  it('anonym am Beamer: nur Anzahl pro Team', async () => {
    const { server, pin } = await setup({ teamAssignment: 'random', anonymity: 'beamer' })
    await act(async () => {
      for (let i = 0; i < 3; i++) await server.player(`u${i}`).joinGame(pin, `Kind ${i}`)
    })
    const fox = await screen.findByRole('region', { name: 'Team Füchse' })
    expect(within(fox).getByText('2')).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Team Wale' })).getByText('1')).toBeTruthy()
    expect(screen.queryByText('Kind 0')).toBeNull()
    expect(screen.queryByRole('region', { name: 'ohne Team' })).toBeNull()
  })
})
