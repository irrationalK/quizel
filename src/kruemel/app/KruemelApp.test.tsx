import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { BaseQuestion } from '../../core/types'
import { LocalKruemelServer } from '../localServer'
import { KruemelApp } from './KruemelApp'

const questions = [
  {
    id: 'q1',
    type: 'truefalse',
    prompt: 'Ein Halb ist mehr als ein Drittel.',
    correct: true,
    tags: ['Brüche'],
    explanation: 'Weil 3/6 > 2/6.',
  },
  {
    id: 'q2',
    type: 'mc',
    prompt: 'Was ist 1/2 + 1/4?',
    multi: false,
    tags: ['Brüche'],
    options: [
      { id: 'a', text: '2/6', correct: false, feedback: 'Nenner nicht addieren!' },
      { id: 'b', text: '3/4', correct: true },
    ],
  },
  { id: 'q3', type: 'slide', prompt: 'Merke: gleichnamig machen.' },
] as unknown as BaseQuestion[]

function setup() {
  const server = new LocalKruemelServer()
  const albert = server.addStudent('Albert E.', 'K7M2X9PQ')
  const a = server.addAssignment({
    title: 'Brüche',
    releaseAt: new Date(Date.now() - 3600_000),
    dueAt: new Date(Date.now() + 86400_000),
    questions,
  })
  return { server, albert, a }
}

describe('Lernkrümel für SuS', () => {
  it('ohne Karte: Code eingeben, dann Meine Hausaufgaben', async () => {
    const { server } = setup()
    render(<KruemelApp backend={server.session('u1')} initialPath="/" />)
    fireEvent.change(await screen.findByLabelText('Code deiner Karte'), {
      target: { value: 'ABCD-EFGH' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Anmelden' }))
    expect((await screen.findByRole('alert')).textContent).toContain('gibt es nicht')
    fireEvent.change(screen.getByLabelText('Code deiner Karte'), {
      target: { value: 'k7m2-x9pq' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Anmelden' }))
    expect(await screen.findByRole('heading', { name: 'Meine Hausaufgaben' })).toBeTruthy()
    expect(screen.getByText('Albert E.')).toBeTruthy()
    expect(await screen.findByText(/offen · bis/)).toBeTruthy()
  })

  it('QR-Code: zwei Versuche, Lösung erst nach Abschluss, Ergebnisseite', async () => {
    const { server, a } = setup()
    render(<KruemelApp backend={server.session('u2')} initialPath="/karte/K7M2X9PQ" />)
    fireEvent.click(await screen.findByRole('button', { name: /Brüche/ }))

    // Frage 1: richtig im 1. Versuch
    expect(await screen.findByText('Frage 1 von 3')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Richtig/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Prüfen' }))
    expect(await screen.findByText('Richtig!')).toBeTruthy()
    expect(screen.getByText('Weil 3/6 > 2/6.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }))

    // Frage 2: falsch, Rückmeldung ohne Lösung, dann zweiter Versuch
    expect(await screen.findByText('Frage 2 von 3')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /2\/6/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Prüfen' }))
    expect(await screen.findByText('Leider falsch')).toBeTruthy()
    expect(screen.getByText('Nenner nicht addieren!')).toBeTruthy()
    expect(screen.queryByText('Richtige Lösung')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Zweiter Versuch' }))
    fireEvent.click(screen.getByRole('button', { name: /3\/4/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Prüfen' }))
    expect(await screen.findByText('Richtig!')).toBeTruthy()
    expect(screen.getByText('Richtige Lösung')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }))

    // Infofolie, dann Ergebnis
    expect(await screen.findByText('Merke: gleichnamig machen.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }))
    expect(await screen.findByText('Geschafft!')).toBeTruthy()
    expect(screen.getByText('100 %')).toBeTruthy()
    expect(screen.getByText('2 von 2 Fragen richtig')).toBeTruthy()
    expect(screen.getByText(/In Versuch 2 verbessert: 1 Frage/)).toBeTruthy()
    const tags = screen.getByRole('heading', { name: 'Nach Themen' }).parentElement!
    expect(within(tags).getByText('2 / 2 richtig')).toBeTruthy()

    // Lehrkraft-Übersicht stimmt
    const detail = await server.teacherApi().getAssignment(a.id)
    expect(detail.rows[0]).toMatchObject({ status: 'done', score: 1 })
  })

  it('Weitermachen: angefangene Eingabe und Stand bleiben erhalten', async () => {
    const { server, a } = setup()
    const backend = server.session('u3')
    await backend.redeem('K7M2X9PQ')
    await backend.check(a.id, 0, { value: false })
    await backend.saveDraft(a.id, 1, { selected: ['b'] })
    render(<KruemelApp backend={backend} initialPath={`/aufgabe/${a.id}`} />)
    // Frage 1 hat noch einen zweiten Versuch → dort geht es weiter
    expect(await screen.findByText('Frage 1 von 3')).toBeTruthy()
    expect(screen.getByText('Leider falsch')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Zweiter Versuch' }))
    fireEvent.click(screen.getByRole('button', { name: /Richtig/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Prüfen' }))
    expect(await screen.findByText('Richtig!')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }))
    // Entwurf von Frage 2 ist vorausgewählt
    await screen.findByText('Frage 2 von 3')
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Prüfen' }))
    })
    expect(await screen.findByText('Richtig!')).toBeTruthy()
    await waitFor(() =>
      expect(server.attempts.filter((t) => t.questionIndex === 1)[0].payload).toEqual({
        selected: ['b'],
      }),
    )
  })

  it('nach der Frist: Hinweis und Abgabe gilt als verspätet', async () => {
    const { server, a } = setup()
    const later = new Date(Date.now() + 2 * 86400_000)
    server.now = () => later
    render(
      <KruemelApp backend={server.session('u4')} initialPath="/karte/K7M2X9PQ" now={() => later} />,
    )
    expect(await screen.findByText(/offen · Frist vorbei/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Brüche/ }))
    expect(await screen.findByText(/zählt als verspätet/)).toBeTruthy()
    const backend = server.session('u4')
    await backend.check(a.id, 0, { value: true })
    await backend.check(a.id, 1, { selected: ['b'] })
    const detail = await server.teacherApi().getAssignment(a.id)
    expect(detail.rows[0].status).toBe('late')
  })

  it('erledigt: eigener Abschnitt, Ergebnis mit allen Fragen, beide Versuche ansehen', async () => {
    const { server, a } = setup()
    server.addAssignment({
      title: 'Terme',
      releaseAt: new Date(Date.now() - 3600_000),
      dueAt: new Date(Date.now() + 3 * 86400_000),
      questions,
    })
    const backend = server.session('u5')
    await backend.redeem('K7M2X9PQ')
    await backend.check(a.id, 0, { value: true })
    await backend.check(a.id, 1, { selected: ['a'] })
    await backend.check(a.id, 1, { selected: ['b'] })
    render(<KruemelApp backend={backend} initialPath="/" />)

    const todo = (await screen.findByRole('heading', { name: 'Zu erledigen' })).parentElement!
    expect(within(todo).getByRole('button', { name: /Terme/ })).toBeTruthy()
    const done = screen.getByRole('heading', { name: 'Erledigt' }).parentElement!
    fireEvent.click(within(done).getByRole('button', { name: /Brüche/ }))

    expect(await screen.findByText('Geschafft!')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Frage 1: richtig' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Frage 3: Info' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Frage 2: richtig' }))
    expect(await screen.findByText('Frage 2 von 3')).toBeTruthy()
    expect(screen.getByText(/1\. Versuch: falsch/)).toBeTruthy()
    expect(screen.getByText('Richtig!')).toBeTruthy()
    expect(screen.getByText('Richtige Lösung')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Prüfen' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Alle Fragen' }))
    expect(await screen.findByText('Geschafft!')).toBeTruthy()
  })
})
