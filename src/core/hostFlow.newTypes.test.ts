import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { LocalGameServer } from '../lib/localBackend'
import { getLogicFor } from '../questions/logicRegistry'
import type { GameRow } from './backend'
import { advance } from './hostFlow'
import { parseQuizJson } from './quizSchema'
import { buildSummary } from './summary'

const parsed = parseQuizJson(
  readFileSync(join(__dirname, '../../quizzes/examples/infofolie-umfrage-fehler.json'), 'utf8'),
)
if (!parsed.ok) throw new Error(parsed.errors.join('\n'))
const questions = parsed.value.questions

describe('Ablauf mit Infofolie, Fehler finden und Umfrage', () => {
  it('Folie ohne Antwort, Umfrage ohne Lösung und Punkte, Fehler finden mit Rückmeldung', async () => {
    const server = new LocalGameServer()
    const quizId = server.addQuiz('Beispiel', questions.length)
    const { gameId, pin } = await server.host.createGame(quizId, {
      speedPoints: true,
      showLeaderboard: 'every',
    })
    const mia = server.player('u-mia')
    await mia.joinGame(pin, 'Mia')
    let game: GameRow = await server.host.getGame(gameId)
    const step = async () =>
      (game = await advance({ backend: server.host, game, questions, logicFor: getLogicFor }))

    // Infofolie: kein Zeitlimit, „Weiter“ springt direkt zur nächsten Frage
    await step()
    expect(game.publicQuestion?.type).toBe('slide')
    expect(game.publicQuestion?.data).toEqual({ title: 'Merksatz: Satz vom Nullprodukt' })
    expect(game.phaseEndsAt).toBeNull()
    await expect(mia.submitAnswer(gameId, 0, 1, {})).rejects.toThrow()
    await step()
    expect(game.status).toBe('question')
    expect(game.currentIndex).toBe(1)

    // Fehler finden: falsche Zeile mit Rückmeldung
    expect(JSON.stringify(game.publicQuestion)).not.toContain('verloren')
    await mia.submitAnswer(gameId, 1, 1, { line: 1 })
    await step() // closed
    expect(game.distribution).toEqual({ counts: { '1': 1 }, total: 1 })
    await step() // reveal
    expect(game.reveal?.solution).toBe(1)
    let mine = await mia.getMyAnswers(gameId)
    expect(mine[0]).toMatchObject({ correctness: 1, points: 1000 })
    expect(mine[0].feedback).toContain('verloren')

    await step() // leaderboard
    await step() // Frage 3 (pq-Formel)
    await mia.submitAnswer(gameId, 2, 1, { line: 0 })
    await step()
    await step()
    await step() // leaderboard

    // Umfrage: Verteilung ohne Lösung, keine Punkte
    await step()
    expect(game.publicQuestion?.type).toBe('poll')
    await mia.submitAnswer(gameId, 3, 1, { selected: ['b'] })
    await step()
    await step()
    expect(game.reveal?.correctShare).toBeNull()
    expect(game.reveal?.solution).toBeNull()
    expect(game.reveal?.distribution.counts).toEqual({ b: 1 })
    mine = await mia.getMyAnswers(gameId)
    expect(mine.find((a) => a.questionIndex === 3)?.points).toBe(0)

    // Mehrfach-Umfrage, dann Ende (keine Rangliste nach Umfragen nötig, aber erlaubt)
    while (game.currentIndex < 4 || game.status !== 'question') await step()
    await mia.submitAnswer(gameId, 4, 1, { selected: ['a', 'c'] })
    while ((game.status as string) !== 'finished') await step()
    expect((await mia.getMyPlayer(gameId))?.score).toBe(1000)

    // Zusammenfassung: Folie und Umfragen zählen nicht
    const summary = buildSummary(game.leaderboard!.questionTags!, await mia.getMyAnswers(gameId))
    expect(summary.total).toBe(2)
    expect(summary.correct).toBe(1)
  })
})
