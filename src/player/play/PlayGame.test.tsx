import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { GameRow } from '../../core/backend'
import { advance } from '../../core/hostFlow'
import { parseQuizFile } from '../../core/quizSchema'
import type { PartialSettings } from '../../core/settings'
import { LocalGameServer } from '../../lib/localBackend'
import { getLogicFor } from '../../questions/logicRegistry'
import { JoinGame } from '../JoinPage'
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
      tags: ['Zahlen'],
      options: [
        { id: 'a', text: 'drei', correct: false, feedback: 'Drei ist ungerade.' },
        { id: 'b', text: 'vier', correct: true },
      ],
    },
    { id: 'q2', type: 'truefalse', prompt: 'Eins ist prim.', tags: ['Primzahlen'], correct: false },
  ],
})
if (!parsed.ok) throw new Error(parsed.errors.join())
const questions = parsed.value.questions

async function setup(settings: PartialSettings) {
  const server = new LocalGameServer()
  const quizId = server.addQuiz('Testquiz', questions.length)
  const { gameId, pin } = await server.host.createGame(quizId, {
    speedPoints: true,
    showLeaderboard: 'every',
    ...settings,
  })
  let game: GameRow = await server.host.getGame(gameId)
  const step = async () => {
    await act(async () => {
      game = await advance({ backend: server.host, game, questions, logicFor: getLogicFor })
    })
  }
  const player = server.player('u-me')
  render(
    <MemoryRouter initialEntries={[`/join/${pin}`]}>
      <Routes>
        <Route path="/join/:pin" element={<JoinGame backend={player} pin={pin} />} />
        <Route
          path="/play/:gameId"
          element={<PlayGame backend={player} gameId={gameId} offsetMs={0} />}
        />
      </Routes>
    </MemoryRouter>,
  )
  return { server, gameId, pin, step }
}

async function click(el: HTMLElement) {
  await act(async () => {
    fireEvent.click(el)
  })
}

describe('SuS-Ansicht', () => {
  it('tritt bei, antwortet und sieht Auflösung, Platz und Zusammenfassung', async () => {
    const { step } = await setup({ speedPoints: false })

    const input = await screen.findByLabelText('Dein Spitzname')
    fireEvent.change(input, { target: { value: 'A' } })
    await click(screen.getByRole('button', { name: 'Beitreten' }))
    expect(screen.getByText(/2 bis 20 Zeichen lang/)).toBeTruthy()

    fireEvent.change(input, { target: { value: 'Mia' } })
    await click(screen.getByRole('button', { name: 'Beitreten' }))
    expect(await screen.findByText('Du bist dabei!')).toBeTruthy()

    // Frage 1: falsch antworten
    await step()
    expect(await screen.findByText('Welche Zahl ist gerade?')).toBeTruthy()
    await click(screen.getByRole('button', { name: /drei/ }))
    expect(await screen.findByText('Antwort gespeichert')).toBeTruthy()

    await step() // closed
    expect(await screen.findByText('Abgabe geschlossen')).toBeTruthy()
    await step() // reveal
    expect(await screen.findByText('Falsch')).toBeTruthy()
    expect(screen.getByText('Drei ist ungerade.')).toBeTruthy()
    expect(screen.getByText('✗ deine Wahl')).toBeTruthy()

    await step() // leaderboard
    expect(await screen.findByText('Zwischenstand')).toBeTruthy()
    expect(screen.getByText('Platz 1')).toBeTruthy()

    // Frage 2: richtig
    await step()
    await click(await screen.findByRole('button', { name: /Falsch/ }))
    await step()
    await step()
    expect(await screen.findByText('+1.000 Punkte')).toBeTruthy()

    await step() // finished
    expect(await screen.findByText('Deine Zusammenfassung')).toBeTruthy()
    expect(screen.getByText('1 von 2')).toBeTruthy()
    expect(screen.getByText('Zahlen')).toBeTruthy()
    expect(screen.getByText('0/1')).toBeTruthy()
    expect(screen.getByText('1/1')).toBeTruthy()
  })

  it('kommt nach Neuladen direkt zurück und ohne Punkte keine Punkteanzeige', async () => {
    const { server, pin, gameId, step } = await setup({ scoring: false, anonymity: 'full' })
    // Bei voller Anonymität: Zufallsname
    expect(await screen.findByText(/Zufallsnamen/)).toBeTruthy()
    await click(screen.getByRole('button', { name: 'Beitreten' }))
    expect(await screen.findByText('Du bist dabei!')).toBeTruthy()
    expect(screen.getByText(/Am Beamer erscheint dein Name nicht/)).toBeTruthy()

    await step()
    await click(await screen.findByRole('button', { name: /vier/ }))
    await step()
    await step()
    expect(await screen.findByText('Richtig')).toBeTruthy()
    expect(screen.queryByText(/Punkte/)).toBeNull()

    // „Neuladen“: gleiche Sitzung, Beitrittsseite leitet direkt ins Spiel
    const info = await server.player('u-me').lookupGame(pin)
    expect(info?.alreadyJoined).toBe(true)
    expect(info?.gameId).toBe(gameId)
  })

  it('Sicherheitsabfrage geht nach Ablauf der Zeit noch bis zur Auflösung', async () => {
    const { server, gameId, step } = await setup({ confidence: 'ask' })
    fireEvent.change(await screen.findByLabelText('Dein Spitzname'), { target: { value: 'Mia' } })
    await click(screen.getByRole('button', { name: 'Beitreten' }))
    await screen.findByText('Du bist dabei!')

    await step()
    await click(await screen.findByRole('button', { name: /vier/ }))
    expect(await screen.findByText('Antwort gespeichert')).toBeTruthy()

    await step() // closed: Abgabe geschlossen, Abfrage noch da
    expect(await screen.findByText('Abgabe geschlossen')).toBeTruthy()
    await click(screen.getByRole('button', { name: 'geraten' }))
    const [answer] = await server.host.listAnswers(gameId, 0, 1)
    expect(answer.confidence).toBe(3)

    await step() // reveal: keine Abfrage mehr
    await screen.findByText('Richtig')
    expect(screen.queryByText('Wie sicher bist du?')).toBeNull()
  })

  it('meldet unbekannte PIN', async () => {
    const server = new LocalGameServer()
    render(
      <MemoryRouter>
        <JoinGame backend={server.player('u')} pin="999999" />
      </MemoryRouter>,
    )
    expect(await screen.findByText('Spiel nicht gefunden')).toBeTruthy()
  })
})
