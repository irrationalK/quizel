import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { GameRow } from '../core/backend'
import { advance } from '../core/hostFlow'
import { parseQuizJson } from '../core/quizSchema'
import type { PartialSettings } from '../core/settings'
import { getLogicFor } from '../questions/logicRegistry'
import { LocalGameServer } from './localBackend'
import { formatReport, simulatePlayers } from './simulation'

const parsed = parseQuizJson(
  readFileSync(join(__dirname, '../../quizzes/examples/grundversion-mc-truefalse.json'), 'utf8'),
)
if (!parsed.ok) throw new Error(parsed.errors.join('\n'))
const questions = parsed.value.questions

async function waitFor(cond: () => Promise<boolean>, timeoutMs = 4000) {
  const start = Date.now()
  while (!(await cond())) {
    if (Date.now() - start > timeoutMs) throw new Error('Zeitüberschreitung')
    await new Promise((r) => setTimeout(r, 10))
  }
}

/** Host spielt das Quiz durch: weiter, sobald alle geantwortet haben */
async function runGame(settings: PartialSettings, players = 30) {
  const server = new LocalGameServer()
  const quizId = server.addQuiz('Lasttest', questions.length)
  const { gameId, pin } = await server.host.createGame(quizId, settings)
  const lines: string[] = []
  const sim = simulatePlayers({
    pin,
    players,
    createPlayer: (i) => server.player(`sim-${i}`),
    pollMs: 50,
    maxAnswerDelayMs: 30,
    log: (l) => lines.push(l),
  })
  await waitFor(async () => (await server.host.listPlayers(gameId)).length === players)

  let game: GameRow = await server.host.getGame(gameId)
  while (game.status !== 'finished') {
    game = await advance({ backend: server.host, game, questions, logicFor: getLogicFor })
    if (game.status === 'question') {
      const { currentIndex, round } = game
      await waitFor(
        async () => (await server.host.listAnswers(gameId, currentIndex, round)).length === players,
      )
    }
  }
  const report = await sim
  return { report, lines, players: await server.host.listPlayers(gameId) }
}

describe('Lasttest-Simulation', () => {
  it('30 Spieler treten bei, antworten auf jede Frage, Punkte stimmen', async () => {
    const { report, lines, players } = await runGame({ speedPoints: true })
    expect(report.errors).toEqual([])
    expect(report.finished).toBe(true)
    expect(report.joined).toBe(30)
    expect(report.phases).toHaveLength(questions.length)
    for (const s of report.phases) expect(s.accepted).toBe(30)
    expect(new Set(players.map((p) => p.nickname)).size).toBe(30)
    // zufällige Antworten: nicht alle haben gleich viele Punkte
    expect(new Set(players.map((p) => p.score)).size).toBeGreaterThan(1)
    expect(lines[0]).toContain('Lasttest')
    expect(formatReport(report)).toContain('✓ Keine Fehler')
  })

  it('läuft auch ohne Punkte und mit Zufallsnamen', async () => {
    const { report, players } = await runGame({ scoring: false, anonymity: 'full' }, 10)
    expect(report.errors).toEqual([])
    expect(players.every((p) => p.score === 0)).toBe(true)
  })

  it('meldet falsche Punkte', async () => {
    const server = new LocalGameServer()
    const quizId = server.addQuiz('Lasttest', questions.length)
    const { gameId, pin } = await server.host.createGame(quizId, {})
    const sim = simulatePlayers({
      pin,
      players: 2,
      // Gerät 1 meldet 1 Punkt zu viel
      createPlayer: (i) => {
        const b = server.player(`sim-${i}`)
        if (i !== 0) return b
        return {
          ...b,
          getMyPlayer: async (id: string) => {
            const me = await b.getMyPlayer(id)
            return me && { ...me, score: me.score + 1 }
          },
        }
      },
      pollMs: 20,
      maxAnswerDelayMs: 5,
    })
    await waitFor(async () => (await server.host.listPlayers(gameId)).length === 2)
    let game: GameRow = await server.host.getGame(gameId)
    while (game.status !== 'finished') {
      game = await advance({ backend: server.host, game, questions, logicFor: getLogicFor })
      await new Promise((r) => setTimeout(r, 40))
    }
    const report = await sim
    expect(report.errors).toHaveLength(1)
    expect(report.errors[0]).toMatch(/^Sim 1: Punkte \d+, erwartet \d+$/)
    expect(formatReport(report)).toContain('✗ 1 Fehler')
  })

  it('meldet eine unbekannte PIN', async () => {
    const server = new LocalGameServer()
    const report = await simulatePlayers({
      pin: '000000',
      players: 3,
      createPlayer: (i) => server.player(`sim-${i}`),
    })
    expect(report.errors[0]).toContain('kein laufendes Spiel')
    expect(report.joined).toBe(0)
  })
})
