import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import type { HostBackend } from '../../core/backend'
import { parseQuizFile } from '../../core/quizSchema'
import type { PartialSettings } from '../../core/settings'
import { LocalGameServer } from '../../lib/localBackend'
import { HostGame } from './HostGamePage'

const parsed = parseQuizFile({
  format: 'quizel',
  version: 1,
  title: 'Test',
  questions: [
    {
      id: 'q1',
      type: 'mc',
      prompt: 'Welche Zahl ist gerade?',
      options: [
        { id: 'a', text: 'drei', correct: false },
        { id: 'b', text: 'vier', correct: true },
      ],
      explanation: 'Vier ist durch zwei teilbar.',
    },
    { id: 'q2', type: 'truefalse', prompt: 'Eins ist prim.', correct: false },
  ],
})
if (!parsed.ok) throw new Error(parsed.errors.join())
const questions = parsed.value.questions

async function setup(settings: PartialSettings, offsetMs = 0, answerDelayMs = 0) {
  const server = new LocalGameServer()
  // Antworten mit Verzögerung laden – wie über das Netz bei Supabase
  const backend: HostBackend = {
    ...server.host,
    listAnswers: async (...args) => {
      await new Promise((r) => setTimeout(r, answerDelayMs))
      return server.host.listAnswers(...args)
    },
    // Realtime-Meldungen kommen etwas später an als die Antwort des RPC
    subscribeGame: (id, cb) =>
      server.host.subscribeGame(id, (g) => setTimeout(() => cb(g), answerDelayMs / 3)),
  }
  const quizId = server.addQuiz('Testquiz', questions.length)
  const { gameId, pin } = await server.host.createGame(quizId, {
    speedPoints: true,
    showLeaderboard: 'every',
    ...settings,
  })
  render(
    <MemoryRouter>
      <HostGame
        backend={backend}
        gameId={gameId}
        loadQuestions={async () => questions}
        offsetMs={offsetMs}
      />
    </MemoryRouter>,
  )
  await screen.findByText('Warte auf Mitspielende …')
  const anna = server.player('u-anna')
  const ben = server.player('u-ben')
  await act(async () => {
    await anna.joinGame(pin, 'Anna')
    await ben.joinGame(pin, 'Ben')
  })
  return { server, gameId, pin, anna, ben }
}

/** Klick inkl. der folgenden asynchronen Zustandsänderungen */
async function click(el: HTMLElement) {
  await act(async () => {
    fireEvent.click(el)
  })
}

describe('HostGame (Beamer-Ansicht)', () => {
  it('spielt ein Quiz von der Lobby bis zum Podium', async () => {
    const { gameId, anna, ben, pin } = await setup({ speedPoints: false }, 0, 30)

    expect(await screen.findByText('2 sind dabei')).toBeTruthy()
    expect(screen.getByText('Anna')).toBeTruthy()
    expect(screen.getByText(pin.slice(0, 3) + ' ' + pin.slice(3))).toBeTruthy()

    await click(screen.getByRole('button', { name: 'Start' }))
    expect(await screen.findByText('Welche Zahl ist gerade?')).toBeTruthy()
    expect(screen.getByText('0 / 2')).toBeTruthy()

    // Beide antworten → Frage schließt automatisch
    await act(async () => {
      await anna.submitAnswer(gameId, 0, 1, { selected: ['b'] })
      await ben.submitAnswer(gameId, 0, 1, { selected: ['a'] })
    })
    await click(await screen.findByRole('button', { name: 'Auflösen' }))
    expect(await screen.findByText('50 % richtig')).toBeTruthy()
    expect(screen.getByText('✓ richtig')).toBeTruthy()
    expect(screen.getByText('Vier ist durch zwei teilbar.')).toBeTruthy()

    await click(screen.getByRole('button', { name: 'Rangliste' }))
    expect(await screen.findByText('Zwischenstand')).toBeTruthy()
    // erst der alte Stand, dann „+1.000“ und Hochzählen
    const ranking = screen.getByRole('list', { name: 'Rangliste' })
    expect(ranking.textContent).not.toContain('1.000')
    expect(await screen.findByText('+1.000', {}, { timeout: 3000 })).toBeTruthy()
    expect(await screen.findByText('1.000', {}, { timeout: 3000 })).toBeTruthy()

    await click(screen.getByRole('button', { name: 'Nächste Frage' }))
    expect(await screen.findByText('Eins ist prim.')).toBeTruthy()
    // Regression: Zähler der vorigen Frage (2 / 2) darf die neue Frage nicht sofort schließen
    await act(async () => {
      await new Promise((r) => setTimeout(r, 100))
    })
    expect(screen.getByText('0 / 2')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Auflösen' })).toBeNull()
    await click(screen.getByRole('button', { name: 'Zeit beenden' }))
    await click(await screen.findByRole('button', { name: 'Auflösen' }))
    await click(await screen.findByRole('button', { name: 'Zum Podium' }))
    expect(await screen.findByText('Podium')).toBeTruthy()
    expect(screen.getByText('1.000 Punkte')).toBeTruthy()
  })

  it('zeigt bei Anonymität keine Namen und ohne Punkte kein Podium', async () => {
    const { gameId, anna } = await setup({ anonymity: 'full', scoring: false })

    expect(await screen.findByText('Mitspielende')).toBeTruthy()
    expect(screen.getByText('2')).toBeTruthy()
    expect(screen.queryByText('Anna')).toBeNull()
    expect(screen.getByText('anonym')).toBeTruthy()
    expect(screen.getByText('ohne Punkte')).toBeTruthy()

    await click(screen.getByRole('button', { name: 'Start' }))
    await act(async () => {
      await anna.submitAnswer(gameId, 0, 1, { selected: ['b'] })
    })
    await click(screen.getByRole('button', { name: 'Zeit beenden' }))
    await click(await screen.findByRole('button', { name: 'Auflösen' }))
    // ohne Punkte keine Rangliste: direkt zur nächsten Frage
    await click(await screen.findByRole('button', { name: 'Nächste Frage' }))
    await click(await screen.findByRole('button', { name: 'Zeit beenden' }))
    await click(await screen.findByRole('button', { name: 'Auflösen' }))
    await screen.findByText('✓ richtig')
    // letzte Frage: „Weiter“ heißt „Quiz beenden“ (ohne Rückfrage), kein zweiter Knopf
    expect(screen.getAllByRole('button', { name: 'Quiz beenden' })).toHaveLength(1)
    await click(screen.getByRole('button', { name: 'Quiz beenden' }))
    expect(await screen.findByText('Das Quiz ist beendet')).toBeTruthy()
    expect(screen.queryByText('Podium')).toBeNull()
  })

  it('Quiz vorzeitig beenden: Rückfrage, dann Podium', async () => {
    // ohne Schnelligkeit: volle 1000 Punkte, egal wie lange die Antwort im Test dauert
    const { gameId, anna } = await setup({ speedPoints: false })
    await click(screen.getByRole('button', { name: 'Start' }))
    await act(async () => {
      await anna.submitAnswer(gameId, 0, 1, { selected: ['b'] })
    })
    await click(screen.getByRole('button', { name: 'Zeit beenden' }))
    await click(await screen.findByRole('button', { name: 'Auflösen' }))
    await screen.findByText('✓ richtig')

    // Abbrechen ändert nichts
    await click(screen.getByRole('button', { name: 'Mehr ▴' }))
    await click(screen.getByRole('menuitem', { name: 'Quiz beenden' }))
    expect(screen.getByRole('alertdialog', { name: 'Quiz wirklich beenden?' })).toBeTruthy()
    await click(screen.getByRole('button', { name: 'Abbrechen' }))
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(screen.getByText('✓ richtig')).toBeTruthy()

    await click(screen.getByRole('button', { name: 'Mehr ▴' }))
    await click(screen.getByRole('menuitem', { name: 'Quiz beenden' }))
    await click(screen.getByRole('button', { name: 'Ja, beenden' }))
    expect(await screen.findByText('Podium')).toBeTruthy()
    expect(screen.getByText('1.000 Punkte')).toBeTruthy()
  })

  it('Quiz vorzeitig beenden ohne Punkte: „Das Quiz ist beendet“ mit gespielten Fragen', async () => {
    const { gameId, anna } = await setup({ scoring: false })
    await click(screen.getByRole('button', { name: 'Start' }))
    await act(async () => {
      await anna.submitAnswer(gameId, 0, 1, { selected: ['b'] })
    })
    await click(screen.getByRole('button', { name: 'Zeit beenden' }))
    await click(await screen.findByRole('button', { name: 'Auflösen' }))
    await click(await screen.findByRole('button', { name: 'Nächste Frage' }))
    await screen.findByText('Eins ist prim.')
    // letzte Frage läuft: „Quiz beenden“ bricht sie ab
    await click(screen.getByRole('button', { name: 'Mehr ▴' }))
    await click(screen.getByRole('menuitem', { name: 'Quiz beenden' }))
    expect(screen.getByText(/Die laufende Frage und alle weiteren Fragen/)).toBeTruthy()
    await click(screen.getByRole('button', { name: 'Ja, beenden' }))
    expect(await screen.findByText('Das Quiz ist beendet')).toBeTruthy()
    expect(screen.getByText(/1 Frage · 2 Mitspielende/)).toBeTruthy()
  })

  it('beginnt bei der gewählten Startfrage', async () => {
    await setup({ startIndex: 1 })
    await click(await screen.findByRole('button', { name: 'Start bei Frage 2' }))
    expect(await screen.findByText('Eins ist prim.')).toBeTruthy()
    expect(screen.getByText('Frage 2 / 2')).toBeTruthy()
  })

  it('schließt die Frage, wenn die Zeit abgelaufen ist', async () => {
    // Host-Uhr 7 s voraus: 5 s Zeitlimit + 1 s Toleranz sind sofort vorbei
    await setup({ defaultTimeLimit: 5 }, 7000)
    await click(await screen.findByRole('button', { name: 'Start' }))
    await screen.findByText('Welche Zahl ist gerade?')
    await waitFor(() => expect(screen.getByRole('button', { name: 'Auflösen' })).toBeTruthy())
  })
})
