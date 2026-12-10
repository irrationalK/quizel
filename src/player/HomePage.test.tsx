import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { LocalGameServer } from '../lib/localBackend'
import { HomePage } from './HomePage'
import {
  CURRENT_GAME_MAX_AGE_MS,
  forgetCurrentGame,
  recallCurrentGame,
  rememberCurrentGame,
} from './pinMemory'

async function joinedGame() {
  const server = new LocalGameServer()
  const quizId = server.addQuiz('Test', 1)
  const { gameId, pin } = await server.host.createGame(quizId, {})
  const player = server.player('u1')
  await player.joinGame(pin, 'Mia')
  return { server, gameId, player }
}

function renderHome(backend: Parameters<typeof HomePage>[0]['backend']) {
  render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route path="/" element={<HomePage backend={backend} />} />
        <Route path="/play/:gameId" element={<p>Spielansicht</p>} />
      </Routes>
    </MemoryRouter>,
  )
}

afterEach(() => forgetCurrentGame())

describe('Startseite', () => {
  it('leitet zurück ins laufende Spiel', async () => {
    const { gameId, player } = await joinedGame()
    rememberCurrentGame(gameId)
    renderHome(() => player)
    expect(await screen.findByText('Spielansicht')).toBeTruthy()
  })

  it('zeigt die PIN-Eingabe, wenn das Spiel beendet ist', async () => {
    const { server, gameId, player } = await joinedGame()
    await server.host.startPhase(gameId, {
      status: 'finished',
      index: -1,
      round: 1,
      durationS: null,
    })
    rememberCurrentGame(gameId)
    renderHome(() => player)
    expect(await screen.findByLabelText('Spiel-PIN')).toBeTruthy()
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.queryByText('Spielansicht')).toBeNull()
    expect(recallCurrentGame()).toBeNull()
  })

  it('vergisst Spiele, deren Ansicht lange nicht offen war', () => {
    rememberCurrentGame('g1', 1000)
    expect(recallCurrentGame(CURRENT_GAME_MAX_AGE_MS, 1000 + CURRENT_GAME_MAX_AGE_MS)).toBe('g1')
    expect(recallCurrentGame(CURRENT_GAME_MAX_AGE_MS, 2000 + CURRENT_GAME_MAX_AGE_MS)).toBeNull()
  })
})
