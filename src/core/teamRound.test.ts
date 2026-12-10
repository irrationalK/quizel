import { describe, expect, it } from 'vitest'
import { LocalGameServer } from '../lib/localBackend'
import { getLogicFor } from '../questions/logicRegistry'
import type { AnswerRow, GameRow } from './backend'
import { nextPhase, TEAM_TRANSITION_S } from './gameFlow'
import { advance } from './hostFlow'
import { parseQuizFile, type Question } from './quizSchema'
import { resolveSettings, type PartialSettings } from './settings'
import { buildTeamHint, canonicalKey, joinedDuringRound2 } from './teamRound'
import { defaultTeam } from './teams'

const quizFile = {
  format: 'quizel',
  version: 1,
  title: 'Teamrunde',
  questions: [
    {
      id: 'q1',
      type: 'mc',
      prompt: 'Welche Zahl ist gerade?',
      tags: ['Zahlen'],
      timeLimit: 20,
      options: [
        { id: 'a', text: '3', correct: false, feedback: 'Ungerade!' },
        { id: 'b', text: '4', correct: true },
        { id: 'c', text: '5', correct: false },
      ],
    },
    {
      id: 'q2',
      type: 'poll',
      prompt: 'Wie geht’s?',
      options: [
        { id: 'x', text: 'gut' },
        { id: 'y', text: 'schlecht' },
      ],
    },
  ],
}

function parsed() {
  const p = parseQuizFile(quizFile)
  if (!p.ok) throw new Error(p.errors.join())
  return p.value.questions as Question[]
}

const answer = (playerId: string, payload: unknown): AnswerRow => ({
  id: playerId,
  playerId,
  questionIndex: 0,
  round: 1,
  payload,
  confidence: null,
  responseMs: 1000,
  correctness: null,
  points: null,
  feedback: null,
  autoSubmitted: false,
})

describe('Ablauf mit Teamrunde', () => {
  const questions = parsed()
  const ctx = (settings: PartialSettings, mode: 'single' | 'team') => ({
    questions,
    settings: resolveSettings(settings),
    logicFor: getLogicFor,
    mode,
  })

  it('Runde 1 → Runde 2 → geschlossen, nur im Teammodus und bei Fragen mit Lösung', () => {
    const on = ctx({ teamRound: true }, 'team')
    const r1 = { status: 'question' as const, index: 0, round: 1 }
    expect(nextPhase(r1, on)).toEqual({ status: 'question', index: 0, round: 2 })
    expect(nextPhase({ ...r1, round: 2 }, on)).toEqual({ status: 'closed', index: 0, round: 2 })
    // Umfrage: keine Teamrunde
    expect(nextPhase({ ...r1, index: 1 }, on).status).toBe('closed')
    // Einzelmodus oder ausgeschaltet: wie bisher
    expect(nextPhase(r1, ctx({ teamRound: true }, 'single')).status).toBe('closed')
    expect(nextPhase(r1, ctx({}, 'team')).status).toBe('closed')
  })
})

describe('Verteilung je Team', () => {
  const [mc] = parsed()
  const logic = getLogicFor(mc)

  it('zählt je Options-ID (unabhängig von gemischter Reihenfolge am Gerät)', () => {
    const hint = buildTeamHint(
      mc,
      [
        answer('p1', { selected: ['b'] }),
        answer('p2', { selected: ['b'] }),
        answer('p3', { selected: ['a'] }),
        answer('p4', { kaputt: true }),
      ],
      logic,
      5,
    )
    expect(hint).toEqual({ members: 5, answered: 4, distinct: 2, counts: { b: 2, a: 1 } })
  })

  it('einig, wenn alle dasselbe geantwortet haben', () => {
    const hint = buildTeamHint(mc, [answer('p1', { selected: ['c'] })], logic, 1)
    expect(hint.distinct).toBe(1)
  })

  it('canonicalKey ist unabhängig von der Reihenfolge der Felder', () => {
    expect(canonicalKey({ b: 1, a: [2, { y: 1, x: 2 }] })).toBe(
      canonicalKey({ a: [2, { x: 2, y: 1 }], b: 1 }),
    )
    expect(canonicalKey([1, 2])).not.toBe(canonicalKey([2, 1]))
  })
})

describe('Teamrunde am LocalGameServer', () => {
  async function setup(settings: PartialSettings = {}) {
    let clock = Date.UTC(2026, 11, 10, 9)
    const server = new LocalGameServer({ now: () => clock })
    const questions = parsed()
    const quizId = server.addQuiz('Teamrunde', questions.length)
    const { gameId, pin } = await server.host.createGame(
      quizId,
      { teamRound: true, teamRoundTime: 40, teamAssignment: 'choose', ...settings },
      { mode: 'team', teams: [defaultTeam(0), defaultTeam(1)] },
    )
    const [fox, whale] = await server.host.listTeams(gameId)
    let game: GameRow = await server.host.getGame(gameId)
    const step = async () =>
      (game = await advance({ backend: server.host, game, questions, logicFor: getLogicFor }))
    const join = async (uid: string, name: string, teamId: string | null) => {
      const p = server.player(uid)
      const res = await p.joinGame(pin, name, { teamId })
      return { p, id: res.playerId }
    }
    return {
      server,
      gameId,
      fox,
      whale,
      step,
      join,
      game: () => game,
      tick: (ms: number) => (clock += ms),
    }
  }

  it('Runde 1 ohne Punkte, Runde 2 mit Punkten; Verteilung nur fürs eigene Team', async () => {
    const env = await setup()
    const anna = await env.join('u1', 'Anna', env.fox.id)
    const ben = await env.join('u2', 'Ben', env.fox.id)
    const cleo = await env.join('u3', 'Cleo', env.whale.id)

    await env.step() // Runde 1
    expect(env.game()).toMatchObject({ status: 'question', round: 1 })
    expect(env.game().publicQuestion).toMatchObject({ teamRound: true, timeLimit: 20 })
    await anna.p.submitAnswer(env.gameId, 0, 1, { selected: ['a'] }, null)
    await ben.p.submitAnswer(env.gameId, 0, 1, { selected: ['b'] }, null)
    await cleo.p.submitAnswer(env.gameId, 0, 1, { selected: ['b'] }, null)
    await anna.p.setConfidence(env.gameId, 0, 1, 1)

    await env.step() // automatisch Runde 2
    const g = env.game()
    expect(g).toMatchObject({ status: 'question', round: 2 })
    expect(g.publicQuestion).toMatchObject({ teamRound: true, timeLimit: 40 })
    expect(Date.parse(g.phaseEndsAt!) - Date.parse(g.phaseStartedAt!)).toBe(
      (40 + TEAM_TRANSITION_S) * 1000,
    )
    // Lösung bleibt verborgen: Runde 1 ist noch nicht geprüft
    expect((await anna.p.getMyAnswers(env.gameId))[0].correctness).toBeNull()
    expect(await anna.p.getMyTeamHint(env.gameId, 0)).toEqual({
      members: 2,
      answered: 2,
      distinct: 2,
      counts: { a: 1, b: 1 },
    })
    expect(await cleo.p.getMyTeamHint(env.gameId, 0)).toEqual({
      members: 1,
      answered: 1,
      distinct: 1,
      counts: { b: 1 },
    })

    // Anna korrigiert sich, Ben bleibt, Cleo antwortet nicht mehr
    env.tick((TEAM_TRANSITION_S + 10) * 1000)
    await anna.p.submitAnswer(env.gameId, 0, 2, { selected: ['b'] }, null)
    await ben.p.submitAnswer(env.gameId, 0, 2, { selected: ['b'] }, null)
    await env.step() // geschlossen
    expect(env.game()).toMatchObject({ status: 'closed', round: 2 })
    expect(env.game().distribution).toEqual({ counts: { b: 2 }, total: 2 })
    await env.step() // Auflösung
    const reveal = env.game().reveal!
    expect(reveal.correctShare).toBe(1)
    expect(reveal.round1).toEqual({
      distribution: { counts: { a: 1, b: 2 }, total: 3 },
      correctShare: 2 / 3,
    })

    const mine = await anna.p.getMyAnswers(env.gameId)
    const r1 = mine.find((a) => a.round === 1)!
    const r2 = mine.find((a) => a.round === 2)!
    expect(r1).toMatchObject({ correctness: 0, points: 0, feedback: 'Ungerade!', confidence: 1 })
    expect(r2).toMatchObject({ correctness: 1, points: 1000 })
    const players = await env.server.host.listPlayers(env.gameId)
    expect(Object.fromEntries(players.map((p) => [p.nickname, p.score]))).toEqual({
      Anna: 1000,
      Ben: 1000,
      Cleo: 0,
    })
    const teams = await env.server.host.listTeams(env.gameId)
    expect(teams.map((t) => t.score)).toEqual([1000, 0])
  })

  it('Schnelligkeit zählt in Runde 2 ohne den Übergang', async () => {
    const env = await setup({ speedPoints: true })
    const anna = await env.join('u1', 'Anna', env.fox.id)
    await env.step()
    await env.step() // Runde 2 (niemand hat in Runde 1 geantwortet)
    env.tick((TEAM_TRANSITION_S + 20) * 1000) // Hälfte von 40 s
    await anna.p.submitAnswer(env.gameId, 0, 2, { selected: ['b'] }, null)
    await env.step()
    await env.step()
    const [a] = await anna.p.getMyAnswers(env.gameId)
    expect(a.points).toBe(750)
  })

  it('wer während Runde 2 beitritt, ist erst ab der nächsten Frage dabei', async () => {
    const env = await setup()
    await env.join('u1', 'Anna', env.fox.id)
    await env.step()
    await env.step()
    env.tick(1000)
    const late = await env.join('u9', 'Zoe', env.whale.id)
    const me = (await late.p.getMyPlayer(env.gameId))!
    expect(joinedDuringRound2(env.game(), me)).toBe(true)
    await expect(
      late.p.submitAnswer(env.gameId, 0, 2, { selected: ['b'] }, null),
    ).rejects.toMatchObject({ code: 'joined_late' })
  })

  it('Spieler ohne Team bekommen keine Verteilung', async () => {
    const env = await setup({ teamAssignment: 'manual' })
    const solo = await env.join('u1', 'Anna', null)
    await env.step()
    await solo.p.submitAnswer(env.gameId, 0, 1, { selected: ['a'] }, null)
    await env.step()
    expect(env.game().round).toBe(2)
    expect(await solo.p.getMyTeamHint(env.gameId, 0)).toBeNull()
    await solo.p.submitAnswer(env.gameId, 0, 2, { selected: ['b'] }, null)
  })
})
