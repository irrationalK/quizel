import { describe, expect, it } from 'vitest'
import { LocalGameServer } from '../lib/localBackend'
import { getLogicFor } from '../questions/logicRegistry'
import { BackendError, type GameRow } from './backend'
import { advance, skip } from './hostFlow'
import { parseQuizFile, type Question } from './quizSchema'
import type { PartialSettings } from './settings'
import { defaultTeam, type GameSetup } from './teams'

/** Letzter Stand wird gewertet: Entwürfe werden beim Schließen als Antwort übernommen. */
const quizFile = {
  format: 'quizel',
  version: 1,
  title: 'Entwürfe',
  questions: [
    {
      id: 'q1',
      type: 'order',
      prompt: 'Ordne',
      timeLimit: 20,
      items: [
        { id: 'a', text: 'A' },
        { id: 'b', text: 'B' },
        { id: 'c', text: 'C' },
      ],
    },
    {
      id: 'q2',
      type: 'number',
      prompt: 'Zahl',
      timeLimit: 20,
      fields: [{ label: 'x', kind: 'number' }],
      solution: [2],
    },
  ],
}

function questions(): Question[] {
  const p = parseQuizFile(quizFile)
  if (!p.ok) throw new Error(p.errors.join())
  return p.value.questions
}

async function setup(settings: PartialSettings = {}, setup?: GameSetup) {
  let clock = Date.UTC(2026, 11, 10, 9)
  const server = new LocalGameServer({ now: () => clock })
  const qs = questions()
  const quizId = server.addQuiz('Entwürfe', qs.length)
  const { gameId, pin } = await server.host.createGame(quizId, settings, setup)
  let game: GameRow = await server.host.getGame(gameId)
  const ctx = () => ({ backend: server.host, game, questions: qs, logicFor: getLogicFor })
  const join = async (uid: string, name: string, teamId?: string) => {
    const p = server.player(uid)
    await p.joinGame(pin, name, teamId ? { teamId } : {})
    return p
  }
  return {
    server,
    gameId,
    join,
    step: async () => (game = await advance(ctx())),
    skip: async () => (game = await skip(ctx())),
    tick: (ms: number) => (clock += ms),
  }
}

describe('Letzter Stand wird gewertet', () => {
  it('übernimmt Entwürfe beim Schließen, abgeschickte Antworten bleiben', async () => {
    const env = await setup({ speedPoints: true })
    const anna = await env.join('u1', 'Anna')
    const ben = await env.join('u2', 'Ben')
    const cleo = await env.join('u3', 'Cleo')
    await env.step() // Frage 1

    // Anna: nur Entwurf (letzter Stand richtig); Ben: Entwurf, dann abgeschickt; Cleo: nichts
    await anna.saveDraft(env.gameId, 0, 1, { order: ['b', 'a', 'c'] })
    await anna.saveDraft(env.gameId, 0, 1, { order: ['a', 'b', 'c'] })
    expect(await anna.getMyDraft(env.gameId, 0, 1)).toEqual({ order: ['a', 'b', 'c'] })
    await ben.saveDraft(env.gameId, 0, 1, { order: ['c', 'b', 'a'] })
    env.tick(5000)
    await ben.submitAnswer(env.gameId, 0, 1, { order: ['a', 'b', 'c'] }, null)
    expect(await ben.getMyDraft(env.gameId, 0, 1)).toBeNull()
    // nach dem Abschicken ändert ein Entwurf nichts mehr
    await ben.saveDraft(env.gameId, 0, 1, { order: ['c', 'b', 'a'] })

    // Zähler „x / y geantwortet“ zählt nur Abgaben
    expect(await env.server.host.listAnswers(env.gameId, 0, 1)).toHaveLength(1)

    await env.step() // geschlossen
    const answers = await env.server.host.listAnswers(env.gameId, 0, 1)
    expect(answers).toHaveLength(2)
    const annaAnswer = (await anna.getMyAnswers(env.gameId))[0]
    expect(annaAnswer).toMatchObject({
      payload: { order: ['a', 'b', 'c'] },
      autoSubmitted: true,
      responseMs: 20_000,
    })
    expect((await ben.getMyAnswers(env.gameId))[0]).toMatchObject({
      payload: { order: ['a', 'b', 'c'] },
      autoSubmitted: false,
    })
    expect(await cleo.getMyAnswers(env.gameId)).toEqual([])
    // nach dem Schließen keine Entwürfe mehr
    await expect(cleo.saveDraft(env.gameId, 0, 1, { order: ['a', 'b', 'c'] })).rejects.toThrow(
      BackendError,
    )

    await env.step() // Auflösung
    // Schnelligkeit: übernommener Stand zählt wie am Zeitende abgegeben (halbe Punkte)
    expect((await anna.getMyAnswers(env.gameId))[0]).toMatchObject({ correctness: 1, points: 500 })
    expect((await ben.getMyAnswers(env.gameId))[0].points).toBe(875)
  })

  it('Überspringen übernimmt keine Entwürfe', async () => {
    const env = await setup()
    const anna = await env.join('u1', 'Anna')
    await env.step()
    await anna.saveDraft(env.gameId, 0, 1, { order: ['a', 'b', 'c'] })
    await env.skip()
    expect(await env.server.host.listAnswers(env.gameId, 0, 1)).toEqual([])
  })

  it('Entfernte werden nicht übernommen', async () => {
    const env = await setup()
    const anna = await env.join('u1', 'Anna')
    await env.step()
    await anna.saveDraft(env.gameId, 0, 1, { order: ['a', 'b', 'c'] })
    const [p] = await env.server.host.listPlayers(env.gameId)
    env.server.kick(p.id)
    await env.step()
    expect(await env.server.host.listAnswers(env.gameId, 0, 1)).toEqual([])
  })

  it('Teamrunde: Entwurf aus Runde 1 zählt in der Teamverteilung, Runde 2 ebenso', async () => {
    const env = await setup(
      { teamRound: true, teamRoundTime: 30, teamAssignment: 'choose' },
      { mode: 'team', teams: [defaultTeam(0), defaultTeam(1)] },
    )
    const [fox] = await env.server.host.listTeams(env.gameId)
    const anna = await env.join('u1', 'Anna', fox.id)
    const ben = await env.join('u2', 'Ben', fox.id)
    await env.step() // Runde 1
    await anna.saveDraft(env.gameId, 0, 1, { order: ['a', 'b', 'c'] })
    await ben.submitAnswer(env.gameId, 0, 1, { order: ['c', 'b', 'a'] }, null)
    await env.step() // Runde 2
    expect(await anna.getMyTeamHint(env.gameId, 0)).toMatchObject({ answered: 2, distinct: 2 })
    // Runde 2: Anna bestätigt nicht (Vorauswahl = Entwurf), Ben ändert nur
    await anna.saveDraft(env.gameId, 0, 2, { order: ['a', 'b', 'c'] })
    await ben.saveDraft(env.gameId, 0, 2, { order: ['a', 'b', 'c'] })
    await env.step() // geschlossen
    const r2 = await env.server.host.listAnswers(env.gameId, 0, 2)
    expect(r2).toHaveLength(2)
    expect(r2.every((a) => a.autoSubmitted && a.responseMs === 33_000)).toBe(true)
    await env.step() // Auflösung
    expect(
      (await anna.getMyAnswers(env.gameId)).map((a) => [a.round, a.autoSubmitted, a.correctness]),
    ).toEqual([
      [1, true, 1],
      [2, true, 1],
    ])
  })
})
