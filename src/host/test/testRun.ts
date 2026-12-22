/**
 * Testmodus im Editor (CLAUDE.md 7.5): Ein Spiel läuft komplett im Browser über den
 * LocalGameServer – ohne Datenbank, ohne echte PIN, nichts wird gespeichert.
 * Simulierte Mitspieler antworten mit einstellbarer Trefferquote.
 */
import type { GameRow } from '../../core/backend'
import { goToPhase } from '../../core/hostFlow'
import type { GameSettings } from '../../core/settings'
import type { GameSetup } from '../../core/teams'
import type { BaseQuestion } from '../../core/types'
import { LocalGameServer } from '../../lib/localBackend'
import { simulatePlayers } from '../../lib/simulation'
import { getLogicFor } from '../../questions/logicRegistry'

export const MAX_SIMULATED = 30

export type TestRunOptions = {
  title: string
  questions: BaseQuestion[]
  settings: GameSettings
  setup: GameSetup
  /** Anzahl simulierter Mitspieler (0–30) */
  simulated: number
  /** Anteil richtiger Antworten der simulierten Mitspieler (0–1) */
  hitRate: number
  /** Teamrunde: Anteil, der sich in Runde 2 der Team-Mehrheit anschließt (0–1, Standard 0,6) */
  teamAgreement?: number
  random?: () => number
  now?: () => number
  /** simulierte Mitspieler antworten spätestens so lange nach Fragebeginn (Standard 20 s) */
  maxAnswerDelayMs?: number
  /** Rückfall-Abfrage der Simulation (ms) */
  pollMs?: number
}

/** Für die Rahmen (Beamer, Handy) der Testseite */
export type TestContext = {
  server: LocalGameServer
  questions: BaseQuestion[]
  gameId: string
  pin: string
}

export class TestRun implements TestContext {
  private readonly abort = new AbortController()
  readonly server: LocalGameServer
  readonly questions: BaseQuestion[]
  readonly gameId: string
  readonly pin: string

  private constructor(
    server: LocalGameServer,
    questions: BaseQuestion[],
    gameId: string,
    pin: string,
  ) {
    this.server = server
    this.questions = questions
    this.gameId = gameId
    this.pin = pin
  }

  static async start(options: TestRunOptions): Promise<TestRun> {
    const random = options.random ?? Math.random
    const server = new LocalGameServer({ now: options.now, random })
    const quizId = server.addQuiz(options.title, options.questions.length)
    const { gameId, pin } = await server.host.createGame(quizId, options.settings, options.setup)
    const run = new TestRun(server, options.questions, gameId, pin)
    // Namen aus einer Liste: einer bleibt für das eigene Handy frei
    const names = (await server.player('zaehler').lookupGame(pin))?.codes.length ?? 0
    const max = names > 0 ? Math.min(MAX_SIMULATED, names - 1) : MAX_SIMULATED
    const simulated = Math.max(0, Math.min(max, Math.round(options.simulated)))
    if (simulated > 0) {
      const hitRate = Math.max(0, Math.min(1, options.hitRate))
      // läuft bis zum Spielende bzw. bis `stop()`
      void simulatePlayers({
        pin,
        players: simulated,
        createPlayer: (i) => server.player(`sim-${i + 1}`),
        random,
        now: options.now,
        pollMs: options.pollMs ?? 1500,
        // zügig antworten, auch bei langen Fragezeiten (sonst wartet man im Test minutenlang)
        answerWindow: 0.6,
        maxAnswerDelayMs: options.maxAnswerDelayMs ?? 20_000,
        signal: run.abort.signal,
        // je Phasenbeginn neu antworten: nach einem Sprung zurück antworten alle wieder
        phaseKey: (g) => `${g.currentIndex}:${g.round}:${g.phaseStartedAt}`,
        payloadFor: (g, rnd) => {
          const q = options.questions[g.currentIndex]
          return getLogicFor(q).sampleAnswer(q as never, rnd() < hitRate, rnd)
        },
        // Teamrunde: der Mehrheit folgen oder sich zur richtigen Antwort korrigieren
        teamAgreement: Math.max(0, Math.min(1, options.teamAgreement ?? 0.6)),
        correctionFor: (g, rnd) => {
          const q = options.questions[g.currentIndex]
          return getLogicFor(q).sampleAnswer(q as never, true, rnd)
        },
      })
    }
    return run
  }

  game(): Promise<GameRow> {
    return this.server.host.getGame(this.gameId)
  }

  get paused(): boolean {
    return this.server.isPaused(this.gameId)
  }

  pause(): boolean {
    return this.server.pauseTimer(this.gameId)
  }

  resume(): boolean {
    return this.server.resumeTimer(this.gameId)
  }

  /** Zu einer beliebigen Frage springen; ihre bisherigen Antworten werden verworfen */
  async jumpTo(index: number): Promise<GameRow> {
    if (index < 0 || index >= this.questions.length) throw new Error('Diese Frage gibt es nicht.')
    this.server.clearAnswers(this.gameId, index)
    const game = await this.game()
    return goToPhase(
      { backend: this.server.host, game, questions: this.questions, logicFor: getLogicFor },
      { status: 'question', index, round: 1 },
    )
  }

  /** Simulation beenden (Seite verlassen, Neustart) */
  stop() {
    this.abort.abort()
  }
}
