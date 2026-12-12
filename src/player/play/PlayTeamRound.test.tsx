import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { GameRow } from '../../core/backend'
import { advance } from '../../core/hostFlow'
import { parseQuizFile } from '../../core/quizSchema'
import type { PartialSettings } from '../../core/settings'
import { defaultTeam } from '../../core/teams'
import { LocalGameServer } from '../../lib/localBackend'
import { getLogicFor } from '../../questions/logicRegistry'
import { PlayGame } from './PlayPage'

const parsed = parseQuizFile({
  format: 'quizel',
  version: 1,
  title: 'Teamrunde',
  questions: [
    {
      id: 'q1',
      type: 'mc',
      prompt: 'Welche Zahl ist gerade?',
      tags: ['Zahlen'],
      options: [
        { id: 'a', text: 'drei', correct: false, feedback: 'Drei ist ungerade.' },
        { id: 'b', text: 'vier', correct: true },
        { id: 'c', text: 'fünf', correct: false },
      ],
    },
  ],
})
if (!parsed.ok) throw new Error(parsed.errors.join())
const questions = parsed.value.questions

/** Mia (Gerät im Test) und Ole bei den Füchsen, Pia bei den Walen */
async function setup(settings: PartialSettings = {}) {
  // Beitritt und Runde 1 liegen 30 s zurück (Beitritt muss vor Runde 2 liegen)
  let shift = -30_000
  const server = new LocalGameServer({ now: () => Date.now() + shift })
  const quizId = server.addQuiz('Teamrunde', questions.length)
  const { gameId, pin } = await server.host.createGame(
    quizId,
    { teamRound: true, teamAssignment: 'choose', ...settings },
    { mode: 'team', teams: [defaultTeam(0), defaultTeam(1)] },
  )
  const [fox, whale] = await server.host.listTeams(gameId)
  const me = server.player('u-me')
  const ole = server.player('u-ole')
  const pia = server.player('u-pia')
  await me.joinGame(pin, 'Mia', { teamId: fox.id })
  await ole.joinGame(pin, 'Ole', { teamId: fox.id })
  await pia.joinGame(pin, 'Pia', { teamId: whale.id })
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
          element={<PlayGame backend={me} gameId={gameId} offsetMs={0} />}
        />
      </Routes>
    </MemoryRouter>,
  )
  return {
    server,
    gameId,
    me,
    ole,
    pia,
    step,
    /** Serverzeit verschieben (Übergang überspringen) */
    setShift: (ms: number) => (shift = ms),
  }
}

async function click(el: HTMLElement) {
  await act(async () => {
    fireEvent.click(el)
  })
}

describe('Teamrunde am Handy', () => {
  it(
    'Runde 1 allein, Übergang, Runde 2 mit Vorauswahl und Teamverteilung, Auflösung',
    { timeout: 20_000 },
    async () => {
      const env = await setup({ confidence: 'ask' })
      expect(await screen.findByText('Du bist dabei!')).toBeTruthy()

      await env.step() // Runde 1
      expect(await screen.findByText(/Runde 1 · allein/)).toBeTruthy()
      await click(screen.getByRole('button', { name: /drei/ }))
      expect(await screen.findByText('Antwort gespeichert')).toBeTruthy()
      // Sicherheitsabfrage
      await click(screen.getByRole('button', { name: 'sicher' }))
      expect(screen.getByRole('button', { name: 'sicher' }).getAttribute('aria-pressed')).toBe(
        'true',
      )
      await act(() => env.ole.submitAnswer(env.gameId, 0, 1, { selected: ['b'] }, null))
      await act(() => env.pia.submitAnswer(env.gameId, 0, 1, { selected: ['c'] }, null))

      // Runde 2 (Übergang schon vorbei: Phasenbeginn 10 s zurück)
      env.setShift(-10_000)
      await env.step()
      expect(await screen.findByText(/Runde 2 · im Team/)).toBeTruthy()
      expect(await screen.findByText('Ihr habt 2 verschiedene Antworten.')).toBeTruthy()
      expect(screen.getByText(/2 von 2 haben in Runde 1 geantwortet/)).toBeTruthy()
      // eigene Wahl vorausgewählt, Anzahlen an den Optionen (nur eigenes Team: „fünf“ = 0)
      const drei = screen.getByRole('button', { name: /drei/ })
      expect(drei.getAttribute('aria-pressed')).toBe('true')
      expect(within(drei).getByLabelText('1 aus deinem Team')).toBeTruthy()
      expect(
        within(screen.getByRole('button', { name: /fünf/ })).getByLabelText('0 aus deinem Team'),
      ).toBeTruthy()
      // Einfachwahl gibt erst mit „Bestätigen“ ab
      await click(screen.getByRole('button', { name: /vier/ }))
      expect(screen.queryByText('Antwort gespeichert')).toBeNull()
      await click(screen.getByRole('button', { name: 'Bestätigen' }))
      expect(await screen.findByText('Antwort gespeichert')).toBeTruthy()
      // keine Sicherheitsabfrage in Runde 2
      expect(screen.queryByRole('button', { name: 'sicher' })).toBeNull()

      await env.step() // geschlossen
      await env.step() // Auflösung
      expect(await screen.findByText('Runde 1 (für dich)')).toBeTruthy()
      expect(screen.getByText('Runde 2 (fürs Team)')).toBeTruthy()
      expect(screen.getByText('Falsch')).toBeTruthy()
      expect(screen.getByText('Richtig')).toBeTruthy()
      expect(screen.getByText('+1.000 Punkte')).toBeTruthy()
      // Rückmeldung bezieht sich auf Runde 1
      expect(screen.getByText('Drei ist ungerade.')).toBeTruthy()

      await env.step() // Ende
      expect(await screen.findByText('Deine Zusammenfassung')).toBeTruthy()
      expect(screen.getByText('0 von 1')).toBeTruthy()
      expect(screen.getByText('In Runde 2 verbessert')).toBeTruthy()
      expect(screen.getByText('falsch, aber sicher')).toBeTruthy()
    },
  )

  it('Sicherheitsabfrage zu Runde 1 noch während des Übergangs', async () => {
    const env = await setup({ confidence: 'ask' })
    await screen.findByText('Du bist dabei!')
    await env.step() // Runde 1
    await click(await screen.findByRole('button', { name: /drei/ }))
    await screen.findByText('Antwort gespeichert')
    await act(() => env.ole.submitAnswer(env.gameId, 0, 1, { selected: ['b'] }, null))
    await act(() => env.pia.submitAnswer(env.gameId, 0, 1, { selected: ['c'] }, null))
    // Runde 2 beginnt mit dem Übergang (Phasenbeginn = jetzt)
    env.setShift(0)
    await env.step()
    expect(await screen.findByText('Jetzt im Team!')).toBeTruthy()
    expect(screen.getByText('Runde 1: Wie sicher warst du?')).toBeTruthy()
    await click(screen.getByRole('button', { name: 'geraten' }))
    const [mine] = await env.me.getMyAnswers(env.gameId)
    expect(mine.round).toBe(1)
    expect(mine.confidence).toBe(3)
  })

  it('Übergang, danach allein im Team: Hinweis statt Verteilung', { timeout: 10_000 }, async () => {
    const env = await setup()
    await screen.findByText('Du bist dabei!')
    await act(async () => env.server.kick((await env.ole.getMyPlayer(env.gameId))!.id))
    await env.step()
    // Runde 2 beginnt mit dem Übergang (Phasenbeginn = jetzt)
    env.setShift(0)
    await env.step()
    expect(await screen.findByText('Jetzt im Team!')).toBeTruthy()
    expect(
      await screen.findByText(
        'Du bist gerade allein im Team. Prüfe deine Antwort noch einmal.',
        {},
        { timeout: 4000 },
      ),
    ).toBeTruthy()
    // ohne Antwort in Runde 1: nichts vorausgewählt
    expect(screen.getByRole('button', { name: 'Bestätigen' })).toHaveProperty('disabled', true)
  })
})
