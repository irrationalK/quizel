import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { GameRow, PlayerBackend } from '../../core/backend'
import { advance } from '../../core/hostFlow'
import { parseQuizFile } from '../../core/quizSchema'
import { LocalGameServer } from '../../lib/localBackend'
import { getLogicFor } from '../../questions/logicRegistry'
import { PlayGame } from './PlayPage'

const parsed = parseQuizFile({
  format: 'quizel',
  version: 1,
  title: 'Test',
  questions: [
    {
      id: 'q1',
      type: 'mc',
      prompt: 'Welche Zahl ist gerade?',
      options: [
        { id: 'a', text: 'drei', correct: false, feedback: 'Drei ist ungerade.' },
        { id: 'b', text: 'vier', correct: true },
      ],
    },
  ],
})
if (!parsed.ok) throw new Error(parsed.errors.join())
const questions = parsed.value.questions

describe('Eigene Antwort am Handy', () => {
  it('zeigt die eigene Wahl, auch wenn das Backend fremde Antworten mitliefert', async () => {
    // z. B. Lehrkraft im selben Browser angemeldet: RLS liefert alle Antworten ihres Spiels
    const server = new LocalGameServer()
    const quizId = server.addQuiz('Test', 1)
    const { gameId, pin } = await server.host.createGame(quizId, {})
    const ben = server.player('u-ben')
    const me = server.player('u-me')
    await ben.joinGame(pin, 'Ben')
    await me.joinGame(pin, 'Mia')
    const leaky: PlayerBackend = {
      ...me,
      getMyAnswers: async (id) => [...(await ben.getMyAnswers(id)), ...(await me.getMyAnswers(id))],
    }
    let game: GameRow = await server.host.getGame(gameId)
    const step = async () => {
      await act(async () => {
        game = await advance({ backend: server.host, game, questions, logicFor: getLogicFor })
      })
    }
    render(
      <MemoryRouter initialEntries={[`/play/${gameId}`]}>
        <Routes>
          <Route
            path="/play/:gameId"
            element={<PlayGame backend={leaky} gameId={gameId} offsetMs={0} />}
          />
        </Routes>
      </MemoryRouter>,
    )
    await step() // Frage
    // Ben gibt zuerst (falsch) ab, ich danach richtig
    await act(async () => {
      await ben.submitAnswer(gameId, 0, 1, { selected: ['a'] })
    })
    await act(async () => {
      fireEvent.click(await screen.findByRole('button', { name: /vier/ }))
    })
    expect(await screen.findByText('Antwort gespeichert')).toBeTruthy()
    await step() // geschlossen
    await step() // Auflösung
    expect(await screen.findByText('Richtig')).toBeTruthy()
    expect(screen.getByText('✓ deine Wahl')).toBeTruthy()
    expect(screen.queryByText('✗ deine Wahl')).toBeNull()
    expect(screen.queryByText('Drei ist ungerade.')).toBeNull()
  })
})
