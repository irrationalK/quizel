import { describe, expect, it } from 'vitest'
import { LocalGameServer } from '../lib/localBackend'
import { getLogicFor } from '../questions/logicRegistry'
import type { GameRow } from './backend'
import { endPhase, lastPlayedIndex, nextPhase, playedRange, timeLimitFor } from './gameFlow'
import { advance, endGame } from './hostFlow'
import { parseQuizFile, type Question } from './quizSchema'
import { buildResults, questionRanges } from './results'
import { resolveSettings, type PartialSettings } from './settings'
import { buildSummary } from './summary'

/** Quiz vorzeitig beenden, bei einer späteren Frage einsteigen, Frage ohne Zeitlimit */
const mc = (id: string, tag: string, timeLimit?: number | null) => ({
  id,
  type: 'mc',
  prompt: `Frage ${id}`,
  multi: false,
  tags: [tag],
  ...(timeLimit !== undefined ? { timeLimit } : {}),
  options: [
    { id: 'a', text: 'richtig', correct: true },
    { id: 'b', text: 'falsch', correct: false },
  ],
})

function questions(list = [mc('q1', 'A'), mc('q2', 'B'), mc('q3', 'C'), mc('q4', 'D')]) {
  const p = parseQuizFile({ format: 'quizel', version: 1, title: 'Test', questions: list })
  if (!p.ok) throw new Error(p.errors.join())
  return p.value.questions
}

async function setup(settings: PartialSettings = {}, qs: Question[] = questions()) {
  let clock = Date.UTC(2026, 11, 10, 9)
  const server = new LocalGameServer({ now: () => clock })
  const quizId = server.addQuiz('Test', qs.length)
  const { gameId, pin } = await server.host.createGame(quizId, settings)
  let game: GameRow = await server.host.getGame(gameId)
  const ctx = () => ({ backend: server.host, game, questions: qs, logicFor: getLogicFor })
  const anna = server.player('u1')
  await anna.joinGame(pin, 'Anna')
  return {
    server,
    gameId,
    anna,
    qs,
    game: () => game,
    step: async () => (game = await advance(ctx())),
    end: async () => (game = await endGame(ctx())),
    tick: (ms: number) => (clock += ms),
    results: async () =>
      buildResults({
        questions: qs,
        players: await server.host.listPlayers(gameId),
        teams: [],
        answers: await anna.getMyAnswers(gameId),
        settings: game.settings,
        logicFor: getLogicFor,
        played: playedRange(
          { status: game.status, index: game.currentIndex, round: game.round },
          resolveSettings(game.settings),
          qs.length,
        ).has,
      }),
  }
}

describe('gespielte Fragen', () => {
  it('letzte gespielte Frage je Phase', () => {
    expect(lastPlayedIndex({ status: 'lobby', index: -1, round: 1 })).toBe(-1)
    expect(lastPlayedIndex({ status: 'question', index: 2, round: 1 })).toBe(1)
    expect(lastPlayedIndex({ status: 'closed', index: 2, round: 1 })).toBe(1)
    expect(lastPlayedIndex({ status: 'reveal', index: 2, round: 1 })).toBe(2)
    expect(lastPlayedIndex({ status: 'leaderboard', index: 2, round: 1 })).toBe(2)
    expect(endPhase({ status: 'question', index: 0, round: 2 })).toEqual({
      status: 'finished',
      index: -1,
      round: 1,
    })
  })

  it('Bereich ab der Startfrage, Startfrage wird begrenzt', () => {
    const r = playedRange({ status: 'finished', index: 3, round: 1 }, { startIndex: 2 }, 4)
    expect([0, 1, 2, 3].map(r.has)).toEqual([false, false, true, true])
    const tooFar = playedRange({ status: 'finished', index: 3, round: 1 }, { startIndex: 9 }, 4)
    expect(tooFar.from).toBe(3)
  })

  it('Nummern zusammengefasst', () => {
    expect(questionRanges([0, 1, 2, 7, 9, 10])).toBe('1–3, 8, 10–11')
    expect(questionRanges([4])).toBe('5')
  })
})

describe('Einstieg bei einer späteren Frage', () => {
  it('Start führt direkt zur gewählten Frage, frühere zählen nirgends', async () => {
    const env = await setup({ startIndex: 2 })
    expect(
      nextPhase(
        { status: 'lobby', index: -1, round: 1 },
        { questions: env.qs, settings: resolveSettings({ startIndex: 2 }), logicFor: getLogicFor },
      ),
    ).toEqual({ status: 'question', index: 2, round: 1 })
    await env.step() // Frage 3
    expect(env.game()).toMatchObject({ status: 'question', currentIndex: 2 })
    await env.anna.submitAnswer(env.gameId, 2, 1, { selected: ['a'] }, null)
    for (let i = 0; i < 6; i++) await env.step() // … bis zum Ende
    expect(env.game().status).toBe('finished')

    // Zusammenfassung am Handy: nur Fragen 3 und 4
    const tags = env.game().leaderboard?.questionTags ?? []
    expect(tags).toEqual([null, null, ['C'], ['D']])
    const summary = buildSummary(tags, await env.anna.getMyAnswers(env.gameId))
    expect(summary).toMatchObject({ correct: 1, total: 2 })

    const results = await env.results()
    expect(results.questions.map((q) => q.index)).toEqual([2, 3])
    expect(results.notPlayed).toEqual([0, 1])
    expect(results.tags.map((t) => t.tag).sort()).toEqual(['C', 'D'])
    expect(results.players[0]).toMatchObject({ correct: 1, share: 0.5 })
  })
})

describe('Quiz vorzeitig beenden', () => {
  it('während einer Frage: sie zählt nicht, danach Ende mit Zusammenfassung', async () => {
    const env = await setup()
    await env.step() // Frage 1
    await env.anna.submitAnswer(env.gameId, 0, 1, { selected: ['a'] }, null)
    await env.step() // geschlossen
    await env.step() // Auflösung
    await env.step() // Frage 2
    await env.anna.submitAnswer(env.gameId, 1, 1, { selected: ['a'] }, null)
    await env.anna.saveDraft(env.gameId, 1, 1, { selected: ['a'] })
    await env.end()

    expect(env.game()).toMatchObject({ status: 'finished', currentIndex: 0 })
    expect(env.game().leaderboard?.questionTags).toEqual([['A'], null, null, null])
    // Punkte nur aus Frage 1
    const [anna] = await env.server.host.listPlayers(env.gameId)
    expect(anna.score).toBe(1000)

    const results = await env.results()
    expect(results.questions.map((q) => q.index)).toEqual([0])
    expect(results.notPlayed).toEqual([1, 2, 3])
    expect(results.players[0]).toMatchObject({ correct: 1, share: 1 })
  })

  it('nach einer Auflösung zählt die aufgelöste Frage, in der ersten Frage keine', async () => {
    const env = await setup()
    await env.step()
    await env.step()
    await env.step() // Auflösung Frage 1
    await env.end()
    expect(env.game()).toMatchObject({ status: 'finished', currentIndex: 0 })

    const early = await setup()
    await early.step() // Frage 1 läuft
    await early.end()
    expect(early.game()).toMatchObject({ status: 'finished', currentIndex: -1 })
    expect(early.game().leaderboard?.questionTags).toEqual([null, null, null, null])
    expect((await early.results()).questions).toEqual([])
  })
})

describe('Frage ohne Zeitlimit', () => {
  it('Schema erlaubt null, Phase ohne Zeitende, keine Schnelligkeitspunkte', async () => {
    const qs = questions([mc('q1', 'A', null), mc('q2', 'B')])
    expect(qs[0].timeLimit).toBeNull()
    const settings = resolveSettings({ speedPoints: true })
    expect(timeLimitFor(qs[0], settings, true)).toBeNull()
    expect(timeLimitFor(qs[1], settings, true)).toBe(30)

    const env = await setup({ speedPoints: true }, qs)
    await env.step()
    expect(env.game().phaseEndsAt).toBeNull()
    expect(env.game().publicQuestion?.timeLimit).toBeNull()
    env.tick(120_000) // auch nach zwei Minuten noch möglich
    await env.anna.submitAnswer(env.gameId, 0, 1, { selected: ['a'] }, null)
    await env.step()
    await env.step()
    expect((await env.anna.getMyAnswers(env.gameId))[0]).toMatchObject({
      correctness: 1,
      points: 1000,
    })
  })

  it('ohne Abgabe wird der letzte Stand übernommen', async () => {
    const env = await setup({}, questions([mc('q1', 'A', null)]))
    await env.step()
    await env.anna.saveDraft(env.gameId, 0, 1, { selected: ['b'] })
    await env.step() // geschlossen
    expect((await env.anna.getMyAnswers(env.gameId))[0]).toMatchObject({
      autoSubmitted: true,
      responseMs: null,
    })
  })
})
