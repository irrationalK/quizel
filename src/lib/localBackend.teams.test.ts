import { describe, expect, it } from 'vitest'
import { defaultTeam } from '../core/teams'
import { LocalGameServer } from './localBackend'

function setup() {
  const server = new LocalGameServer()
  const quizId = server.addQuiz('Test', 2)
  return { server, quizId }
}

const teams = (n: number, members?: string[][]) =>
  Array.from({ length: n }, (_, i) => ({ ...defaultTeam(i), members: members?.[i] ?? [] }))

describe('LocalGameServer – Spiel mit Teams anlegen', () => {
  it('legt Teams in Reihenfolge an', async () => {
    const { server, quizId } = setup()
    const { gameId } = await server.host.createGame(
      quizId,
      { teamAssignment: 'random' },
      { mode: 'team', teams: teams(3) },
    )
    expect((await server.host.getGame(gameId)).mode).toBe('team')
    const list = await server.host.listTeams(gameId)
    expect(list.map((t) => [t.name, t.color, t.icon, t.sort, t.score])).toEqual([
      ['Füchse', 'red', 'fox', 0, 0],
      ['Wale', 'blue', 'whale', 1, 0],
      ['Küken', 'yellow', 'chick', 2, 0],
    ])
  })

  it('Einzelspiel hat keine Teams', async () => {
    const { server, quizId } = setup()
    const { gameId } = await server.host.createGame(quizId, {})
    expect((await server.host.getGame(gameId)).mode).toBe('single')
    expect(await server.host.listTeams(gameId)).toEqual([])
  })

  it('prüft Teams und Kürzel wie die Datenbank', async () => {
    const { server, quizId } = setup()
    const create = (settings: object, setup: never) =>
      server.host.createGame(quizId, settings, setup)
    await expect(create({}, { mode: 'team', teams: teams(1) } as never)).rejects.toThrow(
      expect.objectContaining({ code: 'teams_invalid' }),
    )
    await expect(
      create({}, {
        mode: 'team',
        teams: [{ ...defaultTeam(0), name: ' ' }, defaultTeam(1)],
      } as never),
    ).rejects.toThrow(expect.objectContaining({ code: 'teams_invalid' }))
    await expect(
      create({ teamAssignment: 'roster' }, { mode: 'team', teams: teams(2) } as never),
    ).rejects.toThrow(expect.objectContaining({ code: 'roster_empty' }))
    await expect(
      create({ teamAssignment: 'roster' }, {
        mode: 'team',
        teams: teams(2, [['AB'], ['AB']]),
      } as never),
    ).rejects.toThrow(expect.objectContaining({ code: 'roster_invalid' }))
    await expect(
      create({ anonymity: 'full', nicknameMode: 'roster' }, {
        mode: 'single',
        codes: ['AB'],
      } as never),
    ).rejects.toThrow(expect.objectContaining({ code: 'roster_not_allowed' }))
    await expect(
      create({ nicknameMode: 'roster' }, { mode: 'single', codes: [] } as never),
    ).rejects.toThrow(expect.objectContaining({ code: 'roster_empty' }))
  })

  it('nimmt Kürzel-Listen an', async () => {
    const { server, quizId } = setup()
    await expect(
      server.host.createGame(
        quizId,
        { teamAssignment: 'roster' },
        { mode: 'team', teams: teams(2, [['AB', 'CD'], ['EF']]) },
      ),
    ).resolves.toHaveProperty('gameId')
    await expect(
      server.host.createGame(quizId, { nicknameMode: 'roster' }, { mode: 'single', codes: ['AB'] }),
    ).resolves.toHaveProperty('gameId')
  })
})
