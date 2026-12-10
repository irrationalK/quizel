import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { GameRow, PlayerBackend } from '../../core/backend'
import { advance } from '../../core/hostFlow'
import { parseQuizFile } from '../../core/quizSchema'
import { LocalGameServer } from '../../lib/localBackend'
import { getLogicFor } from '../../questions/logicRegistry'
import { PlayGame } from './PlayPage'
import { DRAFT_DEBOUNCE_MS } from './useDraftSaver'

const parsed = parseQuizFile({
  format: 'quizel',
  version: 1,
  title: 'Entwürfe',
  questions: [
    {
      id: 'q1',
      type: 'order',
      prompt: 'Ordne die Schritte',
      items: [
        { id: 'a', text: 'Erster Schritt' },
        { id: 'b', text: 'Zweiter Schritt' },
      ],
    },
  ],
})
if (!parsed.ok) throw new Error(parsed.errors.join())
const questions = parsed.value.questions

function show(backend: PlayerBackend, gameId: string) {
  render(
    <MemoryRouter initialEntries={[`/play/${gameId}`]}>
      <Routes>
        <Route
          path="/play/:gameId"
          element={<PlayGame backend={backend} gameId={gameId} offsetMs={0} />}
        />
      </Routes>
    </MemoryRouter>,
  )
}

const wait = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)))

/** Reihenfolge am Gerät (Buchstaben je Zeile) */
async function shownOrder() {
  const items = await screen.findAllByRole('listitem', {}, { timeout: 5000 })
  return items.map((li) => li.textContent ?? '')
}

describe('Letzter Stand am Handy', () => {
  it('speichert die angefangene Reihenfolge, stellt sie nach Neuladen her, wertet sie', async () => {
    const server = new LocalGameServer()
    const quizId = server.addQuiz('Entwürfe', 1)
    const { gameId, pin } = await server.host.createGame(quizId, {})
    const me = server.player('u-me')
    await me.joinGame(pin, 'Mia')
    let game: GameRow = await server.host.getGame(gameId)
    const step = async () => {
      await act(async () => {
        game = await advance({ backend: server.host, game, questions, logicFor: getLogicFor })
      })
    }
    show(me, gameId)
    await step() // Frage
    expect(await screen.findByText('Ordne die Schritte')).toBeTruthy()

    // ohne Änderung wird nichts gespeichert
    await wait(DRAFT_DEBOUNCE_MS + 100)
    expect(await me.getMyDraft(gameId, 0, 1)).toBeNull()

    // die untere Zeile nach oben schieben, nicht abschicken
    const before = await shownOrder()
    const up = screen.getAllByRole('button', { name: /nach oben/ })[1]
    await act(async () => {
      fireEvent.click(up)
    })
    const after = await shownOrder()
    expect(after).toEqual([before[1], before[0]])
    await wait(DRAFT_DEBOUNCE_MS + 100)
    const draft = (await me.getMyDraft(gameId, 0, 1)) as { order: string[] }
    expect(draft.order).toHaveLength(2)

    // Neuladen: angefangener Stand ist wieder da
    cleanup()
    show(me, gameId)
    expect(await screen.findByText('Ordne die Schritte')).toBeTruthy()
    expect(await shownOrder()).toEqual(after)

    // Lehrkraft beendet die Frage: letzter Stand wird gewertet
    await step()
    expect(
      await screen.findByText(/Nicht abgeschickt – dein letzter Stand wird gewertet/),
    ).toBeTruthy()
    await step()
    expect(
      await screen.findByText('Nicht abgeschickt – dein letzter Stand wurde gewertet.'),
    ).toBeTruthy()
    const [answer] = await me.getMyAnswers(gameId)
    expect(answer).toMatchObject({ autoSubmitted: true, payload: draft })
    expect(answer.correctness).not.toBeNull()
  }, 20_000)
})
