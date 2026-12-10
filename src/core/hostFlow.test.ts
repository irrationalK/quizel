import { describe, expect, it } from 'vitest'
import { LocalGameServer } from '../lib/localBackend'
import { getLogicFor } from '../questions/logicRegistry'
import type { GameRow, PlayerBackend } from './backend'
import { advance, previousScores, skip } from './hostFlow'
import { parseQuizFile, type Question } from './quizSchema'
import type { PartialSettings } from './settings'

const quizFile = {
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
        { id: 'a', text: '3', correct: false, feedback: 'Ungerade!' },
        { id: 'b', text: '4', correct: true },
      ],
    },
    { id: 'q2', type: 'truefalse', prompt: '1 ist prim.', tags: ['Primzahlen'], correct: false },
  ],
}

function setup(partial: PartialSettings) {
  // Schnelligkeit und Rangliste nach jeder Frage ausdrücklich (nicht mehr Standard)
  const settings: PartialSettings = { speedPoints: true, showLeaderboard: 'every', ...partial }
  let clock = Date.UTC(2026, 11, 9, 10)
  const server = new LocalGameServer({ now: () => clock })
  const parsed = parseQuizFile(quizFile)
  if (!parsed.ok) throw new Error(parsed.errors.join())
  const questions = parsed.value.questions as Question[]
  const quizId = server.addQuiz('Test', questions.length)
  return {
    server,
    questions,
    quizId,
    tick: (ms: number) => (clock += ms),
    settings,
  }
}

async function play(settings: PartialSettings) {
  const env = setup(settings)
  const { server, questions } = env
  const { gameId, pin } = await server.host.createGame(env.quizId, env.settings)
  let game: GameRow = await server.host.getGame(gameId)
  const ctx = () => ({ backend: server.host, game, questions, logicFor: getLogicFor })
  const step = async () => (game = await advance(ctx()))

  const anna = server.player('u-anna')
  const ben = server.player('u-ben')
  const cleo = server.player('u-cleo')
  const ids: Record<string, string> = {}
  for (const [name, p] of [
    ['Anna', anna],
    ['Ben', ben],
    ['Cleo', cleo],
  ] as [string, PlayerBackend][]) {
    ids[name] = (await p.joinGame(pin, name)).playerId
  }

  // Frage 1: Anna richtig (schnell), Ben richtig (langsam), Cleo falsch
  await step()
  expect(game.status).toBe('question')
  expect(JSON.stringify(game.publicQuestion)).not.toContain('correct')
  await anna.submitAnswer(gameId, 0, 1, { selected: ['b'] })
  env.tick(20_000)
  await ben.submitAnswer(gameId, 0, 1, { selected: ['b'] })
  await cleo.submitAnswer(gameId, 0, 1, { selected: ['a'] })
  await step()
  expect(game.status).toBe('closed')
  expect(game.distribution).toEqual({ counts: { a: 1, b: 2 }, total: 3 })
  expect(game.reveal).toBeNull()
  await step()
  expect(game.status).toBe('reveal')
  expect(game.reveal?.solution).toEqual(['b'])
  expect(game.reveal?.correctShare).toBeCloseTo(2 / 3)
  const cleoAnswers = await cleo.getMyAnswers(gameId)
  expect(cleoAnswers[0].feedback).toBe('Ungerade!')

  return {
    env,
    game,
    step,
    ids,
    anna,
    ben,
    cleo,
    gameId,
    skip: async () => (game = await skip(ctx())),
    get: () => game,
  }
}

describe('Kompletter Spielablauf (localBackend)', () => {
  it('mit Punkten, Schnelligkeit und Rangliste', async () => {
    const run = await play({ speedPoints: true, defaultTimeLimit: 30 })
    await run.step()
    let game = run.get()
    expect(game.status).toBe('leaderboard')
    expect(game.leaderboard?.top.map((e) => e.nickname)).toEqual(['Anna', 'Ben', 'Cleo'])
    expect(game.leaderboard?.top.map((e) => e.score)).toEqual([1000, 667, 0])
    // Stand vor der Frage (für die Animation): alle bei 0
    expect(game.leaderboard?.top.map((e) => e.previousScore)).toEqual([0, 0, 0])

    await run.step()
    game = run.get()
    expect(game.status).toBe('question')
    expect(game.currentIndex).toBe(1)
    await run.anna.submitAnswer(run.gameId, 1, 1, { value: false })
    await run.step() // closed
    await run.step() // reveal
    await run.step() // finished
    game = run.get()
    expect(game.status).toBe('finished')
    expect(game.leaderboard?.final).toBe(true)
    expect(game.leaderboard?.ranks[run.ids.Anna]).toBe(1)
    expect(game.leaderboard?.questionTags).toEqual([['Zahlen'], ['Primzahlen']])
    expect((await run.anna.getMyPlayer(run.gameId))?.score).toBe(2000)
  })

  it('ohne Punkte: keine Punkte, keine Rangliste, Rückmeldung bleibt', async () => {
    const run = await play({ scoring: false })
    const answers = await run.ben.getMyAnswers(run.gameId)
    expect(answers[0].correctness).toBe(1)
    expect(answers[0].points).toBe(0)
    await run.step()
    expect(run.get().status).toBe('question') // keine Rangliste
    expect(run.get().publicQuestion?.points).toBe(0)
  })

  it('Anonymität am Beamer: keine Namen in der Rangliste, aber Plätze', async () => {
    const run = await play({ anonymity: 'beamer' })
    await run.step()
    const board = run.get().leaderboard!
    expect(board.top).toEqual([])
    expect(board.ranks[run.ids.Anna]).toBe(1)
  })

  it('Überspringen und späte Antworten', async () => {
    const run = await play({ defaultTimeLimit: 25 })
    await run.step() // leaderboard
    await run.step() // question 2
    run.env.tick(26_500)
    await expect(run.anna.submitAnswer(run.gameId, 1, 1, { value: false })).rejects.toThrow(
      /abgelaufen/,
    )
    await run.skip()
    expect(run.get().status).toBe('finished')
  })
})

describe('Beitritt (localBackend)', () => {
  it('Zufallsnamen bei voller Anonymität, Wiedereinstieg, doppelte Namen', async () => {
    const env = setup({})
    const { gameId: _g, pin } = await env.server.host.createGame(env.quizId, { anonymity: 'full' })
    const p = env.server.player('u1')
    const first = await p.joinGame(pin, 'Echter Name')
    expect(first.nickname).not.toBe('Echter Name')
    expect(first.avatar).toBeTruthy()
    expect((await p.joinGame(pin, null)).rejoined).toBe(true)

    const other = await env.server.host.createGame(env.quizId, {})
    await env.server.player('u2').joinGame(other.pin, 'Anna')
    await expect(env.server.player('u3').joinGame(other.pin, 'anna')).rejects.toThrow(/vergeben/)
  })
})

describe('previousScores', () => {
  const player = (id: string, score: number) => ({
    id,
    gameId: 'g',
    nickname: id,
    avatar: null,
    teamId: null,
    score,
    kicked: false,
    joinedAt: '',
  })
  const answer = (playerId: string, points: number) =>
    ({ id: `${playerId}-${points}`, playerId, points }) as never

  it('zieht die Punkte der aktuellen Frage (alle Runden) ab, nie negativ', () => {
    expect(
      previousScores(
        [player('a', 1500), player('b', 300), player('c', 0)],
        [answer('a', 500), answer('a', 250), answer('c', 0)],
      ),
    ).toEqual({ a: 750, b: 300, c: 0 })
  })
})
