import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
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

  it('Auflösung ohne kurzes „Falsch“, solange das eigene Ergebnis noch lädt', async () => {
    const { server, pin, gameId } = await startedGame()
    const me = renderJoin(server, pin, gameId)
    fireEvent.change(await screen.findByLabelText('Dein Spitzname'), { target: { value: 'Mia' } })
    await click(screen.getByRole('button', { name: 'Beitreten' }))
    await click(await screen.findByRole('button', { name: /Richtig/ }))
    await screen.findByText('Antwort gespeichert')

    // Laden der eigenen Antworten verzögern: der Status ist vorher da
    const load = me.getMyAnswers.bind(me)
    let release = () => {}
    const gate = new Promise<void>((resolve) => (release = resolve))
    me.getMyAnswers = async (id) => {
      await gate
      return load(id)
    }
    let game = await server.host.getGame(gameId)
    const step = async () => {
      await act(async () => {
        game = await advance({ backend: server.host, game, questions, logicFor: getLogicFor })
      })
    }
    await step() // closed
    await step() // reveal
    expect(await screen.findByText('Wird ausgewertet …')).toBeTruthy()
    expect(document.querySelector('[data-result]')).toBeNull()
    await act(async () => release())
    await waitFor(() =>
      expect(document.querySelector('[data-result]')?.getAttribute('data-result')).toBe('correct'),
    )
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
      // wird beim nächsten Nachladen erkannt; nach Spielbeginn kein Neubeitritt
      expect(
        await screen.findByText(
          'Du wurdest entfernt',
          {},
          { timeout: PLAYER_POLL_MS_FOR_TESTS + 1500 },
        ),
      ).toBeTruthy()
      expect(screen.queryByText('Zwei ist gerade.')).toBeNull()
      expect(screen.queryByRole('button', { name: 'Mit neuem Namen beitreten' })).toBeNull()
      // auch über den QR-Code geht es nicht zurück ins Spiel
      expect(await me.joinGame(pin, 'Mia2').catch((e: Error) => e.message)).toBe(
        'Du wurdest aus diesem Spiel entfernt.',
      )
    },
    PLAYER_POLL_MS_FOR_TESTS + 4000,
  )

  it(
    'in der Lobby Entfernte treten mit neuem Namen wieder bei',
    async () => {
      const server = new LocalGameServer()
      const quizId = server.addQuiz('Testquiz', questions.length)
      const { gameId, pin } = await server.host.createGame(quizId, {})
      const me = renderJoin(server, pin, gameId)
      fireEvent.change(await screen.findByLabelText('Dein Spitzname'), {
        target: { value: 'Blödmann' },
      })
      await click(screen.getByRole('button', { name: 'Beitreten' }))
      await screen.findByText(/Schau zum Beamer/)
      const myId = (await me.getMyPlayer(gameId))!.id
      await act(async () => {
        await server.host.kickPlayer(gameId, myId)
      })
      const rejoin = await screen.findByRole(
        'button',
        { name: 'Mit neuem Namen beitreten' },
        { timeout: PLAYER_POLL_MS_FOR_TESTS + 1500 },
      )
      await click(rejoin)
      expect(await screen.findByText(/Wähle einen neuen Namen/)).toBeTruthy()
      fireEvent.change(screen.getByLabelText('Dein Spitzname'), { target: { value: 'Mia' } })
      await click(screen.getByRole('button', { name: 'Beitreten' }))
      expect(await screen.findByText(/Schau zum Beamer/)).toBeTruthy()
      const players = await server.host.listPlayers(gameId)
      expect(players.map((p) => [p.nickname, p.kicked])).toEqual([['Mia', false]])
    },
    PLAYER_POLL_MS_FOR_TESTS + 4000,
  )
})
