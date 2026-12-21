import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { GameRow } from '../../core/backend'
import { advance } from '../../core/hostFlow'
import { parseQuizFile } from '../../core/quizSchema'
import { LocalGameServer } from '../../lib/localBackend'
import { getLogicFor } from '../../questions/logicRegistry'
import { HostGame } from './HostGamePage'
import { answerConfirm } from '../../test/confirm'

const parsed = parseQuizFile({
  format: 'quizel',
  version: 1,
  title: 'Test',
  questions: [
    { id: 'q1', type: 'truefalse', prompt: 'Zwei ist gerade.', correct: true },
    { id: 'q2', type: 'truefalse', prompt: 'Drei ist gerade.', correct: false },
  ],
})
if (!parsed.ok) throw new Error(parsed.errors.join())
const questions = parsed.value.questions

async function prepare() {
  const server = new LocalGameServer()
  const quizId = server.addQuiz('Testquiz', questions.length)
  const { gameId, pin } = await server.host.createGame(quizId, {})
  const anna = server.player('u-anna')
  const ben = server.player('u-ben')
  const annaId = (await anna.joinGame(pin, 'Anna')).playerId
  const benId = (await ben.joinGame(pin, 'Ben')).playerId
  return { server, gameId, pin, anna, ben, annaId, benId }
}

function renderHost(server: LocalGameServer, gameId: string) {
  return render(
    <MemoryRouter>
      <HostGame
        backend={server.host}
        gameId={gameId}
        loadQuestions={async () => questions}
        offsetMs={0}
      />
    </MemoryRouter>,
  )
}

async function click(el: HTMLElement) {
  await act(async () => {
    fireEvent.click(el)
  })
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Host-Robustheit', () => {
  it('setzt nach Neuladen mitten in einer Frage fort (Zähler, automatisches Schließen)', async () => {
    const { server, gameId, anna, ben } = await prepare()
    // Spiel läuft schon: Frage 1, Anna hat geantwortet – dann wird die Host-Seite neu geladen
    let game: GameRow = await server.host.getGame(gameId)
    game = await advance({ backend: server.host, game, questions, logicFor: getLogicFor })
    await anna.submitAnswer(gameId, 0, 1, { value: true })

    renderHost(server, gameId)
    expect(await screen.findByText('Zwei ist gerade.')).toBeTruthy()
    expect(await screen.findByText('1 / 2')).toBeTruthy()
    expect(screen.getByRole('timer')).toBeTruthy()

    await act(async () => {
      await ben.submitAnswer(gameId, 0, 1, { value: false })
    })
    expect(await screen.findByRole('button', { name: 'Auflösen' })).toBeTruthy()
  })

  it('Kursliste: Namen aus der Liste zuweisen, vergebene werden getauscht', async () => {
    const server = new LocalGameServer()
    const quizId = server.addQuiz('Testquiz', questions.length)
    const { gameId, pin } = await server.host.createGame(
      quizId,
      { nicknameMode: 'roster' },
      { mode: 'single', codes: ['Alan T.', 'Albert E.', 'Carl G.'] },
    )
    const annaId = (await server.player('u-a').joinGame(pin, null, { code: 'Carl G.' })).playerId
    const benId = (await server.player('u-b').joinGame(pin, null, { code: 'Albert E.' })).playerId
    renderHost(server, gameId)
    expect(await screen.findByText('2 sind dabei')).toBeTruthy()
    await click(screen.getByRole('button', { name: 'Spieler' }))
    const dialog = screen.getByRole('dialog', { name: 'Spieler verwalten' })
    const nameOf = async (id: string) =>
      (await server.host.listPlayers(gameId)).find((p) => p.id === id)?.nickname

    // „Carl G.“ bekommt den freien Namen „Alan T.“
    const row = () => within(dialog).getByText('Carl G.').closest('li') as HTMLElement
    await waitFor(() =>
      expect(within(row()).getByRole('button', { name: 'Namen ändern' })).toBeTruthy(),
    )
    await click(within(row()).getByRole('button', { name: 'Namen ändern' }))
    const select = within(dialog).getByRole('combobox', { name: 'Name für „Carl G.“' })
    fireEvent.change(select, { target: { value: 'Alan T.' } })
    await click(within(dialog).getByRole('button', { name: 'Speichern' }))
    await waitFor(async () => expect(await nameOf(annaId)).toBe('Alan T.'))

    // vergebener Name: tauschen
    const aliRow = () => within(dialog).getByText('Alan T.').closest('li') as HTMLElement
    await click(within(aliRow()).getByRole('button', { name: 'Namen ändern' }))
    fireEvent.change(within(dialog).getByRole('combobox', { name: 'Name für „Alan T.“' }), {
      target: { value: 'Albert E.' },
    })
    expect(within(dialog).getByText('„Alan T.“ und „Albert E.“ tauschen die Namen.')).toBeTruthy()
    await click(within(dialog).getByRole('button', { name: 'Tauschen' }))
    await waitFor(async () => expect(await nameOf(annaId)).toBe('Albert E.'))
    expect(await nameOf(benId)).toBe('Alan T.')
  })

  it('entfernt und benennt Spieler um; entfernte zählen nicht mehr mit', async () => {
    const { server, gameId, ben, benId } = await prepare()
    renderHost(server, gameId)
    expect(await screen.findByText('2 sind dabei')).toBeTruthy()

    await click(screen.getByRole('button', { name: 'Spieler' }))
    const dialog = screen.getByRole('dialog', { name: 'Spieler verwalten' })

    // Umbenennen: doppelter Name wird abgelehnt
    await click(within(dialog).getAllByRole('button', { name: 'Umbenennen' })[1])
    const input = within(dialog).getByLabelText('Neuer Name für „Ben“')
    fireEvent.change(input, { target: { value: 'Anna' } })
    await click(within(dialog).getByRole('button', { name: 'Speichern' }))
    expect(within(dialog).getByRole('alert').textContent).toContain('schon vergeben')
    fireEvent.change(input, { target: { value: 'Benni' } })
    await click(within(dialog).getByRole('button', { name: 'Speichern' }))
    expect(await within(dialog).findByText('Benni')).toBeTruthy()

    // Entfernen
    await click(within(dialog).getAllByRole('button', { name: 'Entfernen' })[1])
    await answerConfirm('„Benni“ entfernen?', 'Entfernen')
    expect(await within(dialog).findByText('Spieler (1)')).toBeTruthy()
    await click(within(dialog).getByRole('button', { name: 'Schließen' }))
    expect(await screen.findByText('1 ist dabei')).toBeTruthy()
    expect(screen.queryByText('Benni')).toBeNull()

    // Entferntes Gerät kann nicht mehr mitspielen …
    await expect(ben.getGame(gameId)).rejects.toMatchObject({ code: 'kicked' })
    expect((await server.host.listPlayers(gameId)).find((p) => p.id === benId)?.kicked).toBe(true)
    // … darf aber in der Lobby mit neuem Namen neu beitreten
    await act(async () => {
      await ben.joinGame((await server.host.getGame(gameId)).pin, 'Neu')
    })
    expect(await screen.findByText('2 sind dabei')).toBeTruthy()
    expect((await server.host.listPlayers(gameId)).some((p) => p.id === benId)).toBe(false)
  })

  it('schließt, wenn alle verbliebenen Spieler geantwortet haben', async () => {
    const { server, gameId, anna, benId } = await prepare()
    renderHost(server, gameId)
    await click(await screen.findByRole('button', { name: 'Start' }))
    await screen.findByText('Zwei ist gerade.')
    await act(async () => {
      await anna.submitAnswer(gameId, 0, 1, { value: true })
    })
    expect(screen.getByText('1 / 2')).toBeTruthy()
    // Ben wird entfernt → Anna ist die einzige aktive Spielerin und hat geantwortet
    await act(async () => {
      await server.host.kickPlayer(gameId, benId)
    })
    await waitFor(() => expect(screen.getByRole('button', { name: 'Auflösen' })).toBeTruthy())
  })
})
