import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { GameRow } from '../../core/backend'
import { advance } from '../../core/hostFlow'
import { parseQuizFile } from '../../core/quizSchema'
import { LocalGameServer } from '../../lib/localBackend'
import { getLogicFor } from '../../questions/logicRegistry'
import { JoinGame } from '../JoinPage'
import { PlayGame } from './PlayPage'
import { PLAYER_POLL_MS as PLAYER_POLL_MS_FOR_TESTS } from './usePlayerGame'

const parsed = parseQuizFile({
  format: 'quizel',
  version: 1,
  title: 'Test',
  questions: [{ id: 'q1', type: 'truefalse', prompt: 'Zwei ist gerade.', correct: true }],
})
if (!parsed.ok) throw new Error(parsed.errors.join())
const questions = parsed.value.questions

async function startedGame() {
  const server = new LocalGameServer()
  const quizId = server.addQuiz('Testquiz', questions.length)
  const { gameId, pin } = await server.host.createGame(quizId, {})
  await server.player('u-other').joinGame(pin, 'Anna')
  let game: GameRow = await server.host.getGame(gameId)
  game = await advance({ backend: server.host, game, questions, logicFor: getLogicFor })
  return { server, gameId, pin }
}

function renderJoin(server: LocalGameServer, pin: string, gameId: string, userId = 'u-me') {
  const me = server.player(userId)
  render(
    <MemoryRouter initialEntries={[`/join/${pin}`]}>
      <Routes>
        <Route path="/join/:pin" element={<JoinGame backend={me} pin={pin} />} />
        <Route
          path="/play/:gameId"
          element={<PlayGame backend={me} gameId={gameId} offsetMs={0} />}
        />
      </Routes>
    </MemoryRouter>,
  )
  return me
}

async function click(el: HTMLElement) {
  await act(async () => {
    fireEvent.click(el)
  })
}

describe('SuS-Robustheit', () => {
  it('spät Beitretende können die laufende Frage sofort beantworten', async () => {
    const { server, pin, gameId } = await startedGame()
    renderJoin(server, pin, gameId)
    fireEvent.change(await screen.findByLabelText('Dein Spitzname'), { target: { value: 'Mia' } })
    await click(screen.getByRole('button', { name: 'Beitreten' }))
    expect(await screen.findByText('Zwei ist gerade.')).toBeTruthy()
    await click(screen.getByRole('button', { name: /Richtig/ }))
    expect(await screen.findByText('Antwort gespeichert')).toBeTruthy()
  })

  it('schlägt einen Zufallsnamen vor', async () => {
    const { server, pin, gameId } = await startedGame()
    renderJoin(server, pin, gameId)
    const input = (await screen.findByLabelText('Dein Spitzname')) as HTMLInputElement
    await click(screen.getByRole('button', { name: 'Zufallsname vorschlagen' }))
    expect(input.value).toMatch(/^\S+ \S+$/)
  })

  it(
    'zeigt entfernten SuS einen Hinweis',
    async () => {
      const { server, pin, gameId } = await startedGame()
      const me = renderJoin(server, pin, gameId)
      fireEvent.change(await screen.findByLabelText('Dein Spitzname'), {
        target: { value: 'Mia' },
      })
      await click(screen.getByRole('button', { name: 'Beitreten' }))
      await screen.findByText('Zwei ist gerade.')
      const myId = (await me.getMyPlayer(gameId))!.id
      await act(async () => {
        await server.host.kickPlayer(gameId, myId)
      })
      // wird beim nächsten Nachladen erkannt
      expect(
        await screen.findByText(
          'Du wurdest aus diesem Spiel entfernt.',
          {},
          { timeout: PLAYER_POLL_MS_FOR_TESTS + 1500 },
        ),
      ).toBeTruthy()
    },
    PLAYER_POLL_MS_FOR_TESTS + 4000,
  )
})
