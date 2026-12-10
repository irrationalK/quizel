import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { parseQuizFile } from '../../core/quizSchema'
import { defaultTeam } from '../../core/teams'
import { LocalGameServer } from '../../lib/localBackend'
import { HostGame } from './HostGamePage'

const parsed = parseQuizFile({
  format: 'quizel',
  version: 1,
  title: 'Teamrunde',
  questions: [
    {
      id: 'q1',
      type: 'mc',
      prompt: 'Welche Zahl ist gerade?',
      options: [
        { id: 'a', text: 'drei', correct: false },
        { id: 'b', text: 'vier', correct: true },
      ],
    },
  ],
})
if (!parsed.ok) throw new Error(parsed.errors.join())
const questions = parsed.value.questions

async function click(el: HTMLElement) {
  await act(async () => {
    fireEvent.click(el)
  })
}

describe('Teamrunde am Beamer', () => {
  it('Runde 1, automatisch Übergang und Runde 2 mit Zählern je Team, Auflösung im Vergleich', async () => {
    const server = new LocalGameServer()
    const quizId = server.addQuiz('Teamrunde', questions.length)
    const { gameId, pin } = await server.host.createGame(
      quizId,
      { teamRound: true, teamAssignment: 'choose' },
      { mode: 'team', teams: [defaultTeam(0), defaultTeam(1)] },
    )
    const [fox, whale] = await server.host.listTeams(gameId)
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
    const anna = server.player('u-anna')
    const ben = server.player('u-ben')
    const cleo = server.player('u-cleo')
    await act(async () => {
      await anna.joinGame(pin, 'Anna', { teamId: fox.id })
      await ben.joinGame(pin, 'Ben', { teamId: fox.id })
      await cleo.joinGame(pin, 'Cleo', { teamId: whale.id })
    })
    await click(await screen.findByRole('button', { name: 'Start' }))
    expect(await screen.findByText('Runde 1 – jede*r für sich')).toBeTruthy()

    // alle antworten → Runde 2 startet von selbst, zuerst der Übergang
    await act(async () => {
      await anna.submitAnswer(gameId, 0, 1, { selected: ['a'] }, null)
      await ben.submitAnswer(gameId, 0, 1, { selected: ['b'] }, null)
      await cleo.submitAnswer(gameId, 0, 1, { selected: ['b'] }, null)
    })
    expect(await screen.findByText('Jetzt im Team!', {}, { timeout: 6000 })).toBeTruthy()
    expect((await server.host.getGame(gameId)).round).toBe(2)

    // nach dem Übergang (3 s)
    expect(
      await screen.findByText('Runde 2 – besprecht euch im Team', {}, { timeout: 5000 }),
    ).toBeTruthy()
    const counters = screen.getByRole('list', { name: 'Antworten je Team' })
    expect(within(counters).getByText('Füchse').parentElement?.textContent).toContain('0 / 2')
    await act(async () => {
      await anna.submitAnswer(gameId, 0, 2, { selected: ['b'] }, null)
    })
    expect(await within(counters).findByText('1 / 2', {}, { timeout: 6000 })).toBeTruthy()

    await click(screen.getByRole('button', { name: 'Zeit beenden' }))
    await click(await screen.findByRole('button', { name: 'Auflösen' }))
    expect(await screen.findByText(/Runde 1 · allein/)).toBeTruthy()
    expect(screen.getByText(/Runde 2 · im Team/)).toBeTruthy()
  }, 20_000)
})
