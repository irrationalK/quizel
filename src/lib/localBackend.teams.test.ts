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

describe('LocalGameServer – Beitritt im Teammodus', () => {
  async function teamGame(settings: object, members?: string[][]) {
    const { server, quizId } = setup()
    const { gameId, pin } = await server.host.createGame(quizId, settings, {
      mode: 'team',
      teams: teams(3, members),
    })
    const list = await server.host.listTeams(gameId)
    return { server, gameId, pin, list }
  }

  it('Kürzel-Liste: Team aus der Liste, vergebene Kürzel gesperrt', async () => {
    const { server, gameId, pin, list } = await teamGame({ teamAssignment: 'roster' }, [
      ['AB', 'CD'],
      ['EF'],
      ['GH'],
    ])
    const info = await server.player('u1').lookupGame(pin)
    expect(info?.teamAssignment).toBe('roster')
    expect(info?.nicknameMode).toBe('roster')
    expect(info?.teams.map((t) => t.name)).toEqual(['Füchse', 'Wale', 'Küken'])
    const joined = await server.player('u1').joinGame(pin, null, { code: 'EF' })
    expect([joined.nickname, joined.teamId]).toEqual(['EF', list[1].id])
    const after = await server.player('u2').lookupGame(pin)
    expect(after?.codes.find((c) => c.code === 'EF')?.taken).toBe(true)
    await expect(server.player('u2').joinGame(pin, null, { code: 'EF' })).rejects.toThrow(
      expect.objectContaining({ code: 'code_taken' }),
    )
    await expect(server.player('u2').joinGame(pin, null, { code: 'ZZ' })).rejects.toThrow(
      expect.objectContaining({ code: 'code_invalid' }),
    )
    // eigene Teams lesen
    const mine = await server.player('u1').listTeams(gameId)
    expect(mine).toHaveLength(3)
    await expect(server.player('u9').listTeams(gameId)).rejects.toThrow(
      expect.objectContaining({ code: 'not_in_game' }),
    )
  })

  it('SuS wählen: Team ist Pflicht', async () => {
    const { server, pin, list } = await teamGame({ teamAssignment: 'choose' })
    await expect(server.player('u1').joinGame(pin, 'Mia')).rejects.toThrow(
      expect.objectContaining({ code: 'team_invalid' }),
    )
    const joined = await server.player('u1').joinGame(pin, 'Mia', { teamId: list[2].id })
    expect(joined.teamId).toBe(list[2].id)
  })

  it('zufällig: immer ins kleinste Team', async () => {
    const { server, gameId, pin, list } = await teamGame({ teamAssignment: 'random' })
    for (let i = 0; i < 7; i++) await server.player(`u${i}`).joinGame(pin, `Kind ${i}`)
    const players = await server.host.listPlayers(gameId)
    const sizes = list.map((t) => players.filter((p) => p.teamId === t.id).length)
    expect(sizes).toEqual([3, 2, 2])
  })

  it('von Hand: ohne Team, Lehrkraft teilt zu', async () => {
    const { server, gameId, pin, list } = await teamGame({ teamAssignment: 'manual' })
    const joined = await server.player('u1').joinGame(pin, 'Mia')
    expect(joined.teamId).toBeNull()
    await server.host.setPlayerTeam(gameId, joined.playerId, list[0].id)
    expect((await server.player('u1').getMyPlayer(gameId))?.teamId).toBe(list[0].id)
    await server.host.setPlayerTeam(gameId, joined.playerId, null)
    expect((await server.player('u1').getMyPlayer(gameId))?.teamId).toBeNull()
    await expect(server.host.setPlayerTeam(gameId, joined.playerId, 'fremd')).rejects.toThrow(
      expect.objectContaining({ code: 'team_invalid' }),
    )
  })

  it('von Hand: wer nach dem Start beitritt, kommt ins kleinste Team', async () => {
    const { server, gameId, pin, list } = await teamGame({ teamAssignment: 'manual' })
    const mia = await server.player('u1').joinGame(pin, 'Mia')
    const ben = await server.player('u2').joinGame(pin, 'Ben')
    await server.host.setPlayerTeam(gameId, mia.playerId, list[0].id)
    await server.host.setPlayerTeam(gameId, ben.playerId, list[2].id)
    await server.host.startPhase(gameId, { status: 'question', index: 0, round: 1, durationS: 30 })
    expect((await server.player('u3').joinGame(pin, 'Zoe')).teamId).toBe(list[1].id)
  })

  it('Einzelspiel mit Kürzel-Liste', async () => {
    const { server, quizId } = setup()
    const { pin } = await server.host.createGame(
      quizId,
      { nicknameMode: 'roster' },
      { mode: 'single', codes: ['AB', 'CD'] },
    )
    const info = await server.player('u1').lookupGame(pin)
    expect(info?.codes).toEqual([
      { code: 'AB', taken: false },
      { code: 'CD', taken: false },
    ])
    expect(info?.teams).toEqual([])
    const joined = await server.player('u1').joinGame(pin, null, { code: 'CD' })
    expect([joined.nickname, joined.teamId]).toEqual(['CD', null])
  })
})
