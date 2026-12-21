import { act, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { PartialSettings } from '../core/settings'
import { defaultTeam, type GameSetup } from '../core/teams'
import { LocalGameServer } from '../lib/localBackend'
import { PlayGame } from './play/PlayPage'
import { JoinGame } from './JoinPage'

const teams = (members: string[][] = [[], [], []]) =>
  members.map((m, i) => ({ ...defaultTeam(i), members: m }))

async function setup(settings: PartialSettings, gameSetup: GameSetup) {
  const server = new LocalGameServer()
  const quizId = server.addQuiz('Testquiz', 1)
  const { gameId, pin } = await server.host.createGame(quizId, settings, gameSetup)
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
  return { server, gameId, pin }
}

const click = (el: HTMLElement) =>
  act(async () => {
    fireEvent.click(el)
  })

describe('Beitritt im Teammodus', () => {
  it('Team wählen, danach „Du bist in Team …“', async () => {
    await setup({ teamAssignment: 'choose' }, { mode: 'team', teams: teams() })
    fireEvent.change(await screen.findByLabelText('Dein Spitzname'), { target: { value: 'Mia' } })
    await click(screen.getByRole('button', { name: 'Beitreten' }))
    expect(await screen.findByText('Bitte wähle ein Team.')).toBeTruthy()
    await click(screen.getByRole('button', { name: 'Wale' }))
    expect(screen.getByRole('button', { name: 'Wale' }).getAttribute('aria-pressed')).toBe('true')
    await click(screen.getByRole('button', { name: 'Beitreten' }))
    expect(await screen.findByText('Du bist dabei!')).toBeTruthy()
    expect((await screen.findByText(/Du bist in Team/)).textContent).toBe('Du bist in Team Wale')
  })

  it('Kürzel antippen, vergebene sind gesperrt', async () => {
    const { server, pin } = await setup(
      { teamAssignment: 'roster' },
      { mode: 'team', teams: teams([['AB', 'CD'], ['EF'], ['GH']]) },
    )
    await server.player('u-other').joinGame(pin, null, { code: 'CD' })
    // Liste neu laden lassen: anderes Kürzel wählen
    expect(await screen.findByText('Tippe dein Kürzel an')).toBeTruthy()
    expect(screen.queryByLabelText('Dein Spitzname')).toBeNull()
    await click(screen.getByRole('button', { name: 'CD' }))
    await click(screen.getByRole('button', { name: 'Beitreten' }))
    // Rückfrage vor dem Beitritt
    expect(screen.getByText(/Bist du wirklich/).textContent).toBe('Bist du wirklich CD?')
    await click(screen.getByRole('button', { name: 'Ja, ich bin CD' }))
    expect(await screen.findByText('Dieser Name ist schon vergeben.')).toBeTruthy()
    expect((screen.getByRole('button', { name: 'CD' }) as HTMLButtonElement).disabled).toBe(true)
    await click(screen.getByRole('button', { name: 'GH' }))
    await click(screen.getByRole('button', { name: 'Beitreten' }))
    // „Nein, zurück“: Auswahl ändern
    await click(screen.getByRole('button', { name: 'Nein, zurück' }))
    await click(screen.getByRole('button', { name: 'EF' }))
    await click(screen.getByRole('button', { name: 'Beitreten' }))
    await click(screen.getByRole('button', { name: 'Ja, ich bin EF' }))
    expect((await screen.findByText(/Du bist in Team/)).textContent).toBe('Du bist in Team Wale')
  })

  it('Einzelspiel mit Kursliste: Namen antippen und bestätigen', async () => {
    const { server, gameId } = await setup(
      { nicknameMode: 'roster' },
      { mode: 'single', codes: ['Alan T.', 'Albert E.'] },
    )
    expect(await screen.findByText('Tippe deinen Namen an')).toBeTruthy()
    await click(screen.getByRole('button', { name: 'Beitreten' }))
    expect(screen.getByText('Bitte tippe deinen Namen an.')).toBeTruthy()
    await click(screen.getByRole('button', { name: 'Albert E.' }))
    await click(screen.getByRole('button', { name: 'Beitreten' }))
    await click(screen.getByRole('button', { name: 'Ja, ich bin Albert E.' }))
    expect(await screen.findByText('Du bist dabei!')).toBeTruthy()
    expect((await server.host.listPlayers(gameId)).map((p) => p.nickname)).toEqual(['Albert E.'])
  })

  it('von Hand: Warten auf Zuteilung', async () => {
    const { server, gameId } = await setup(
      { teamAssignment: 'manual' },
      { mode: 'team', teams: teams() },
    )
    expect(await screen.findByText(/Die Lehrkraft teilt dich gleich einem Team zu/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Dein Spitzname'), { target: { value: 'Mia' } })
    await click(screen.getByRole('button', { name: 'Beitreten' }))
    expect(
      await screen.findByText('Warte, bis die Lehrkraft dich einem Team zuteilt.'),
    ).toBeTruthy()
    const [me] = await server.host.listPlayers(gameId)
    const [first] = await server.host.listTeams(gameId)
    await server.host.setPlayerTeam(gameId, me.id, first.id)
    // Handy fragt in der Lobby regelmäßig nach
    expect(
      (await screen.findByText(/Du bist in Team/, undefined, { timeout: 4000 })).textContent,
    ).toBe('Du bist in Team Füchse')
  })
})
