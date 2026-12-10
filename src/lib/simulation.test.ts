import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { GameRow } from '../core/backend'
import { advance } from '../core/hostFlow'
import { parseQuizJson } from '../core/quizSchema'
import type { PartialSettings } from '../core/settings'
import { defaultTeam, type GameSetup } from '../core/teams'
import { getLogicFor } from '../questions/logicRegistry'
import { LocalGameServer } from './localBackend'
import { canonicalKey } from '../core/teamRound'
import { formatReport, majorityOf, simulatePlayers, type SimulationOptions } from './simulation'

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
async function runGame(
  settings: PartialSettings,
  players = 30,
  setup?: GameSetup,
  extra: Partial<SimulationOptions> = {},
) {
  const server = new LocalGameServer()
  const quizId = server.addQuiz('Lasttest', questions.length)
  const { gameId, pin } = await server.host.createGame(quizId, settings, setup)
  const lines: string[] = []
  const sim = simulatePlayers({
    pin,
    players,
    createPlayer: (i) => server.player(`sim-${i}`),
    pollMs: 50,
    maxAnswerDelayMs: 30,
    log: (l) => lines.push(l),
    ...extra,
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
  return {
    server,
    gameId,
    report,
    lines,
    players: await server.host.listPlayers(gameId),
    teams: await server.host.listTeams(gameId),
    game,
  }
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

  it('4 Teams à 6 mit Team-Liste: alle im richtigen Team, Teampunkte stimmen', async () => {
    // Kürzel T1-1 … T4-6, je 6 pro Team
    const teams = [0, 1, 2, 3].map((t) => ({
      ...defaultTeam(t),
      members: Array.from({ length: 6 }, (_, m) => `T${t + 1}-${m + 1}`),
    }))
    const {
      report,
      players,
      teams: rows,
      game,
    } = await runGame({ teamAssignment: 'roster', speedPoints: true }, 24, {
      mode: 'team',
      teams,
    })
    expect(report.errors).toEqual([])
    expect(report.finished).toBe(true)
    expect(report.joined).toBe(24)
    for (const s of report.phases) expect(s.accepted).toBe(24)

    // Spitzname = Kürzel, Team passt zur Liste
    expect(rows).toHaveLength(4)
    for (const p of players) {
      const teamNo = Number(p.nickname.slice(1, 2)) - 1
      expect(p.teamId).toBe(rows[teamNo].id)
    }
    expect(report.teams?.map((t) => t.members)).toEqual([6, 6, 6, 6])

    // Teampunkte = gerundeter Durchschnitt der Mitglieder (Standard 'avg')
    for (const t of rows) {
      const members = players.filter((p) => p.teamId === t.id).map((p) => p.score)
      expect(t.score).toBe(Math.round(members.reduce((a, b) => a + b, 0) / 6))
    }
    // Team-Rangliste am Ende: alle 4 Teams, absteigend
    const board = game.leaderboard?.teams ?? []
    expect(board).toHaveLength(4)
    expect(board.map((t) => t.score)).toEqual([...board.map((t) => t.score)].sort((a, b) => b - a))
    expect(formatReport(report)).toMatch(/Team Füchse: 6 simulierte Spieler/)
  })

  it('Teamrunde mit 4 Teams à 6: Runde 2 folgt der Mehrheit, nur Runde 2 bringt Punkte', async () => {
    const teams = [0, 1, 2, 3].map((t) => ({
      ...defaultTeam(t),
      members: Array.from({ length: 6 }, (_, m) => `T${t + 1}-${m + 1}`),
    }))
    const {
      server,
      gameId,
      report,
      players,
      teams: rows,
    } = await runGame(
      { teamAssignment: 'roster', teamRound: true },
      24,
      { mode: 'team', teams },
      { teamAgreement: 1 },
    )
    expect(report.errors).toEqual([])
    expect(report.finished).toBe(true)
    // jede Frage in zwei Runden, jeweils alle 24
    expect(report.phases).toHaveLength(questions.length * 2)
    for (const s of report.phases) expect(s.accepted).toBe(24)
    const teamOf = new Map(players.map((p) => [p.id, p.teamId]))
    for (let i = 0; i < questions.length; i++) {
      const r1 = await server.host.listAnswers(gameId, i, 1)
      const r2 = await server.host.listAnswers(gameId, i, 2)
      expect(r1.every((a) => a.points === 0)).toBe(true)
      for (const t of rows) {
        const own = (rows: typeof r1) => rows.filter((a) => teamOf.get(a.playerId) === t.id)
        // Einigung 100 %: alle im Team geben in Runde 2 dieselbe, häufigste Antwort aus Runde 1
        const counts = new Map<string, number>()
        for (const a of own(r1)) {
          const key = canonicalKey(a.payload)
          counts.set(key, (counts.get(key) ?? 0) + 1)
        }
        const chosen = new Set(own(r2).map((a) => canonicalKey(a.payload)))
        expect(chosen.size).toBe(1)
        expect(counts.get([...chosen][0])).toBe(Math.max(...counts.values()))
      }
    }
  }, 20_000)

  it('majorityOf: häufigste Antwort, unabhängig von der Feldreihenfolge', () => {
    expect(majorityOf([{ a: 1, b: 2 }, { b: 2, a: 1 }, { a: 3 }])).toEqual({ a: 1, b: 2 })
    expect(majorityOf([])).toBeUndefined()
  })

  it('Teams zum Selbstwählen und zufällige Zuteilung', async () => {
    const setup: GameSetup = { mode: 'team', teams: [0, 1, 2].map(defaultTeam) }
    const chosen = await runGame({ teamAssignment: 'choose' }, 12, setup)
    expect(chosen.report.errors).toEqual([])
    expect(chosen.players.every((p) => p.teamId !== null)).toBe(true)

    const random = await runGame({ teamAssignment: 'random', teamScoring: 'sum' }, 12, setup)
    expect(random.report.errors).toEqual([])
    expect(random.report.teams?.map((t) => t.members)).toEqual([4, 4, 4])
    for (const t of random.teams) {
      const sum = random.players.filter((p) => p.teamId === t.id).reduce((a, p) => a + p.score, 0)
      expect(t.score).toBe(sum)
    }
  })

  it('meldet zu wenige freie Kürzel', async () => {
    const server = new LocalGameServer()
    const quizId = server.addQuiz('Lasttest', questions.length)
    const { pin } = await server.host.createGame(
      quizId,
      { nicknameMode: 'roster' },
      { mode: 'single', codes: ['AB', 'CD'] },
    )
    const report = await simulatePlayers({
      pin,
      players: 3,
      createPlayer: (i) => server.player(`sim-${i}`),
    })
    expect(report.errors[0]).toContain('nur 2 freie Kürzel für 3 Spieler')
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
