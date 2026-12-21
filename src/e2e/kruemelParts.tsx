/** Bausteine der Lernkrümel-Testseite (kruemel-e2e.html). */
import { useState } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { BaseQuestion } from '../core/types'
import { AssignmentPage } from '../host/kruemel/AssignmentPage'
import { YearPage } from '../host/kruemel/YearPage'
import { KruemelApp } from '../kruemel/app/KruemelApp'
import { LocalKruemelServer } from '../kruemel/localServer'

const questions = [
  {
    id: 'q1',
    type: 'truefalse',
    prompt: 'Ein Halb ist mehr als ein Drittel.',
    correct: true,
    tags: ['Brüche vergleichen'],
    explanation: 'Gleichnamig: 3/6 ist mehr als 2/6.',
  },
  {
    id: 'q2',
    type: 'mc',
    prompt: 'Was ist 1/2 + 1/4?',
    multi: false,
    tags: ['Brüche addieren'],
    options: [
      { id: 'a', text: 'zwei Sechstel', correct: false, feedback: 'Nenner werden nicht addiert!' },
      { id: 'b', text: 'drei Viertel', correct: true },
      { id: 'c', text: 'ein Halb', correct: false },
    ],
  },
  { id: 'q3', type: 'slide', title: 'Merke', prompt: 'Erst gleichnamig machen, dann addieren.' },
  {
    id: 'q4',
    type: 'poll',
    prompt: 'Wie sicher fühlst du dich?',
    options: [
      { id: 's', text: 'sicher' },
      { id: 'u', text: 'unsicher' },
    ],
  },
] as unknown as BaseQuestion[]

const DAY = 86_400_000
let offset = 0
const server = new LocalKruemelServer()
server.now = () => new Date(Date.now() + offset)
server.course = '7b Mathe'
const albert = server.addStudent('Albert E.', 'MENA2222')
const carl = server.addStudent('Carl G.', 'TQMM3333')
server.addStudent('Alan T.', 'AXYB4444')
// ältere Hausaufgabe, Frist vorbei, von niemandem bearbeitet (für die Jahresübersicht)
server.addAssignment({
  title: 'Terme',
  note: null,
  releaseAt: new Date(Date.now() - 10 * DAY),
  dueAt: new Date(Date.now() - 3 * DAY),
  questions: questions.slice(0, 1),
})
const assignment = server.addAssignment({
  title: 'Brüche',
  note: 'Bitte bis Freitag',
  releaseAt: new Date(Date.now() - DAY),
  dueAt: new Date(Date.now() + 2 * DAY),
  questions,
})

declare global {
  interface Window {
    __kruemelE2E?: { advanceDays(days: number): void; codes: Record<string, string> }
  }
}
window.__kruemelE2E = {
  advanceDays: (days) => {
    offset += days * DAY
  },
  codes: { albert: albert.code, carl: carl.code },
}

export function Child({ name, userId }: { name: string; userId: string }) {
  const [started, setStarted] = useState(0)
  return (
    <section aria-label={name} style={{ width: 420, border: '2px solid #1F1F1F' }}>
      <button type="button" onClick={() => setStarted((n) => n + 1)}>
        {name} neu laden
      </button>
      <KruemelApp key={started} backend={server.session(userId)} initialPath="/" now={server.now} />
    </section>
  )
}

export function Teacher() {
  const [key, setKey] = useState(0)
  return (
    <section aria-label="Lehrkraft" style={{ flex: 1, minWidth: 600, padding: 16 }}>
      <button type="button" onClick={() => setKey((n) => n + 1)}>
        Übersicht aktualisieren
      </button>
      <MemoryRouter key={key} initialEntries={[`/host/hausaufgaben/${assignment.id}`]}>
        <Routes>
          <Route
            path="/host/hausaufgaben/:id"
            element={<AssignmentPage api={server.teacherApi()} />}
          />
          <Route
            path="/host/hausaufgaben/kurs/:courseListId"
            element={<YearPage api={server.teacherApi()} now={server.now()} />}
          />
        </Routes>
      </MemoryRouter>
    </section>
  )
}
