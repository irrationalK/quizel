import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import type { AssignmentDetail, AssignmentSummary, KruemelStudent } from '../../lib/kruemel'
import type { StoredQuiz } from '../../lib/quizzes'
import { AssignmentEditPage } from './AssignmentEditPage'
import { AssignmentPage } from './AssignmentPage'
import { AssignmentsPage } from './AssignmentsPage'
import { AssignPage } from './AssignPage'
import { CardPrintPage } from './CardPrintPage'
import { KruemelCards } from './KruemelCards'
import { answerConfirm } from '../../test/confirm'

const quiz: StoredQuiz = {
  id: 'quiz1',
  title: 'Brüche',
  tags: [],
  settings: {},
  questions: [{ id: 'q', type: 'truefalse', prompt: 'x', correct: true } as never],
  updatedAt: '',
}
const courses = [
  { id: 'c1', name: '7a', members: ['Albert E.', 'Carl G.'], updatedAt: '' },
  { id: 'c2', name: '7b', members: ['Alan T.'], updatedAt: '' },
]
const students: KruemelStudent[] = [
  { id: 's1', name: 'Albert E.', cardCode: 'K7M2X9PQ', cardIssuedAt: '', active: true, devices: 2 },
  { id: 's2', name: 'Carl G.', cardCode: 'ABCDEFGH', cardIssuedAt: '', active: true, devices: 0 },
  { id: 's3', name: 'Alt', cardCode: 'HGFEDCBA', cardIssuedAt: '', active: false, devices: 0 },
]

describe('Als Hausaufgabe aufgeben', () => {
  function renderAssign(createAssignment = vi.fn(async () => 'a1')) {
    render(
      <MemoryRouter initialEntries={['/host/quiz/quiz1/hausaufgabe']}>
        <Routes>
          <Route
            path="/host/quiz/:id/hausaufgabe"
            element={
              <AssignPage
                now={new Date(2027, 0, 5, 14, 0)}
                api={{
                  getQuiz: async () => quiz,
                  listCourseLists: async () => courses,
                  createAssignment,
                }}
              />
            }
          />
          <Route path="/host/hausaufgaben/:id" element={<p>Übersicht</p>} />
        </Routes>
      </MemoryRouter>,
    )
    return createAssignment
  }

  it('Standardwerte: Titel des Quiz, Freigabe jetzt, Frist in 7 Tagen 8:00', async () => {
    const create = renderAssign()
    expect(((await screen.findByLabelText('Titel')) as HTMLInputElement).value).toBe('Brüche')
    expect((screen.getByLabelText('Freigabe') as HTMLInputElement).value).toBe('2027-01-05T14:00')
    expect((screen.getByLabelText('Abgabefrist') as HTMLInputElement).value).toBe(
      '2027-01-12T08:00',
    )
    fireEvent.change(screen.getByLabelText('Kursliste'), { target: { value: 'c2' } })
    fireEvent.click(screen.getByRole('button', { name: 'Hausaufgabe aufgeben' }))
    expect(await screen.findByText('Übersicht')).toBeTruthy()
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({
        quizId: 'quiz1',
        courseListId: 'c2',
        title: 'Brüche',
        settings: { shuffleOptions: true },
        dueAt: new Date(2027, 0, 12, 8, 0),
      }),
    )
  })

  it('Frist vor der Freigabe wird abgelehnt', async () => {
    const create = renderAssign()
    const due = await screen.findByLabelText('Abgabefrist')
    fireEvent.change(due, { target: { value: '2027-01-04T08:00' } })
    fireEvent.click(screen.getByRole('button', { name: 'Hausaufgabe aufgeben' }))
    expect((await screen.findByRole('alert')).textContent).toContain('nach der Freigabe')
    expect(create).not.toHaveBeenCalled()
  })
})

describe('Lernkrümel-Karten', () => {
  it('zeigt Codes und Anmeldungen; neue Karte mit Rückfrage', async () => {
    const newCard = vi.fn(async () => 'ZZZZ2222')
    render(
      <MemoryRouter>
        <KruemelCards
          courseListId="c1"
          hasCards={false}
          api={{ syncStudents: async () => students, newCard }}
        />
      </MemoryRouter>,
    )
    fireEvent.click(screen.getByRole('button', { name: 'Karten anzeigen' }))
    const albert = (await screen.findByText('Albert E.')).closest('tr')!
    expect(within(albert).getByText('K7M2-X9PQ')).toBeTruthy()
    expect(within(albert).getByText('auf 2 Geräten angemeldet')).toBeTruthy()
    expect(screen.getByText(/Alt \(nicht mehr in der Liste\)/)).toBeTruthy()
    fireEvent.click(within(albert).getByRole('button', { name: 'Neue Karte' }))
    await answerConfirm('Neue Karte für „Albert E.“?', 'Neue Karte')
    expect(await within(albert).findByText('ZZZZ-2222')).toBeTruthy()
    expect(within(albert).getByText('nicht angemeldet')).toBeTruthy()
    expect(newCard).toHaveBeenCalledWith('s1')
  })

  it('Druckansicht: nur aktive Kinder bzw. eine Karte', async () => {
    const api = { syncStudents: async () => students, courseName: async () => '7a' }
    const { unmount } = render(
      <MemoryRouter initialEntries={['/host/karten/c1']}>
        <Routes>
          <Route path="/host/karten/:courseListId" element={<CardPrintPage api={api} />} />
        </Routes>
      </MemoryRouter>,
    )
    expect(await screen.findAllByRole('article')).toHaveLength(2)
    expect(screen.getByText('K7M2-X9PQ')).toBeTruthy()
    unmount()
    render(
      <MemoryRouter initialEntries={['/host/karten/c1?kind=s2']}>
        <Routes>
          <Route path="/host/karten/:courseListId" element={<CardPrintPage api={api} />} />
        </Routes>
      </MemoryRouter>,
    )
    await waitFor(() => expect(screen.getAllByRole('article')).toHaveLength(1))
    expect(screen.getByRole('article', { name: 'Karte von Carl G.' })).toBeTruthy()
  })
})

describe('Hausaufgaben-Seiten', () => {
  const summary = (id: string, release: string, due: string): AssignmentSummary => ({
    id,
    title: `HA ${id}`,
    courseListId: 'c1',
    courseName: '7a',
    releaseAt: release,
    dueAt: due,
    questionCount: 4,
    students: 24,
    finished: 18,
    late: 2,
    started: 20,
    averageScore: 0.754,
  })

  it('Liste gruppiert nach läuft / geplant / abgelaufen, Löschen im Menü', async () => {
    const deleteAssignment = vi.fn(async () => {})
    render(
      <MemoryRouter>
        <AssignmentsPage
          now={new Date('2027-01-10T00:00:00Z')}
          api={{
            deleteAssignment,
            listAssignments: async () => [
              summary('1', '2027-01-05T08:00:00Z', '2027-01-12T08:00:00Z'),
              summary('2', '2027-01-15T08:00:00Z', '2027-01-20T08:00:00Z'),
              summary('3', '2026-12-01T08:00:00Z', '2026-12-08T08:00:00Z'),
            ],
          }}
        />
      </MemoryRouter>,
    )
    const running = await screen.findByRole('region', { name: 'Läuft' })
    expect(within(running).getByRole('link', { name: 'HA 1' }).getAttribute('href')).toBe(
      '/host/hausaufgaben/1',
    )
    expect(within(running).getByText(/noch 2 Tage/)).toBeTruthy()
    expect(within(running).getByText(/18 \/ 24 erledigt/)).toBeTruthy()
    expect(within(running).getByText(/⌀ 75 %/)).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Geplant' })).getByText('HA 2')).toBeTruthy()
    expect(
      within(screen.getByRole('region', { name: 'Abgelaufen' })).getByText('HA 3'),
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Aktionen für „HA 3“' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Löschen' }))
    await answerConfirm('Hausaufgabe „HA 3“ löschen?', 'Löschen')
    expect(deleteAssignment).toHaveBeenCalledWith('3')
    await waitFor(() => expect(screen.queryByRole('link', { name: 'HA 3' })).toBeNull())
  })

  it('Übersicht zeigt Status mit Symbol und Text', async () => {
    const detail: AssignmentDetail = {
      id: 'a1',
      title: 'Brüche',
      note: 'bis Freitag',
      quizId: 'quiz1',
      courseListId: 'c1',
      courseName: '7a',
      releaseAt: '2027-01-05T08:00:00Z',
      dueAt: '2027-01-12T08:00:00Z',
      settings: { shuffleOptions: true },
      questions: quiz.questions,
      started: true,
      attempts: [
        {
          studentId: 's1',
          questionIndex: 0,
          attempt: 1,
          payload: { value: false },
          correctness: 0,
          feedback: 'Achte auf das Vorzeichen.',
          closed: false,
          createdAt: '2027-01-11T09:00:00Z',
        },
        {
          studentId: 's1',
          questionIndex: 0,
          attempt: 2,
          payload: { value: true },
          correctness: 1,
          feedback: null,
          closed: true,
          createdAt: '2027-01-12T09:00:00Z',
        },
      ],
      rows: [
        {
          student: { id: 's1', name: 'Albert E.', active: true },
          status: 'late',
          score: 1,
          finishedAt: '2027-01-12T09:00:00Z',
          cells: [{ kind: 'closed', attempts: 2, best: 1 }],
        },
        {
          student: { id: 's2', name: 'Carl G.', active: true },
          status: 'missing',
          score: null,
          finishedAt: null,
          cells: [{ kind: 'none' }],
        },
      ],
    }
    render(
      <MemoryRouter initialEntries={['/host/hausaufgaben/a1']}>
        <Routes>
          <Route
            path="/host/hausaufgaben/:id"
            element={
              <AssignmentPage
                api={{ getAssignment: async () => detail, deleteAssignment: async () => {} }}
              />
            }
          />
        </Routes>
      </MemoryRouter>,
    )
    const albert = (await screen.findByText('Albert E.')).closest('tr')!
    expect(within(albert).getByText('verspätet')).toBeTruthy()
    expect(within(albert).getByText('100 %')).toBeTruthy()
    expect(within(albert).getByLabelText('richtig im 2. Versuch').textContent).toBe('✓2.')
    const carl = screen.getByText('Carl G.').closest('tr')!
    expect(within(carl).getByText('fehlt')).toBeTruthy()
    expect(screen.getByText(/1 \/ 2 erledigt/)).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'Fragen' }))
    // Fragen-Statistik: 1 von 2 Kindern, im 2. Versuch richtig
    expect(
      screen.getByText(/1 von 2 haben sie bearbeitet · 1. Versuch 0 % · gesamt 50 %/),
    ).toBeTruthy()
    expect(screen.getByText(/1× zweiter Versuch, davon 1 dann richtig/)).toBeTruthy()
    expect(screen.getByText(/Häufigster Fehler \(1×\)/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'CSV herunterladen' }))
    expect(screen.getByRole('menuitem', { name: 'CSV je Kind' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Weitere Aktionen' }))
    expect(screen.getByRole('menuitem', { name: 'Löschen' })).toBeTruthy()
  })
})

describe('Hausaufgabe bearbeiten', () => {
  const base: AssignmentDetail = {
    id: 'a1',
    title: 'Brüche',
    note: null,
    quizId: 'quiz1',
    courseListId: 'c1',
    courseName: '7a',
    releaseAt: new Date(2027, 0, 6, 8, 0).toISOString(),
    dueAt: new Date(2027, 0, 12, 8, 0).toISOString(),
    settings: { shuffleOptions: true },
    questions: quiz.questions,
    rows: [],
    attempts: [],
    started: false,
  }
  const newQuiz: StoredQuiz = { ...quiz, questions: [...quiz.questions, ...quiz.questions] }

  function renderEdit(detail: AssignmentDetail, now: Date) {
    const updateAssignment = vi.fn(async () => {})
    render(
      <MemoryRouter initialEntries={['/host/hausaufgaben/a1/bearbeiten']}>
        <Routes>
          <Route
            path="/host/hausaufgaben/:id/bearbeiten"
            element={
              <AssignmentEditPage
                now={now}
                api={{
                  getAssignment: async () => detail,
                  listCourseLists: async () => courses,
                  getQuiz: async () => newQuiz,
                  updateAssignment,
                }}
              />
            }
          />
          <Route path="/host/hausaufgaben/:id" element={<p>Übersicht</p>} />
        </Routes>
      </MemoryRouter>,
    )
    return updateAssignment
  }

  it('vor der Freigabe: Kurs, Mischen und Fragen änderbar', async () => {
    const update = renderEdit(base, new Date(2027, 0, 5, 14, 0))
    const course = (await screen.findByLabelText('Kursliste')) as HTMLSelectElement
    expect(course.disabled).toBe(false)
    fireEvent.change(course, { target: { value: 'c2' } })
    fireEvent.change(screen.getByLabelText('Titel'), { target: { value: 'Brüche 2' } })
    fireEvent.click(await screen.findByRole('switch', { name: /Fragen neu aus dem Quiz/ }))
    fireEvent.click(screen.getByRole('switch', { name: /mischen/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('Übersicht')).toBeTruthy()
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'a1',
        title: 'Brüche 2',
        courseListId: 'c2',
        settings: { shuffleOptions: false },
        questions: newQuiz.questions,
        dueAt: new Date(2027, 0, 12, 8, 0),
      }),
    )
  })

  it('nach der Freigabe: Kurs und Mischen gesperrt, Frist änderbar', async () => {
    const update = renderEdit(base, new Date(2027, 0, 7, 14, 0))
    const course = (await screen.findByLabelText('Kursliste')) as HTMLSelectElement
    expect(course.disabled).toBe(true)
    expect((screen.getByRole('switch', { name: /mischen/ }) as HTMLInputElement).disabled).toBe(
      true,
    )
    expect(screen.queryByRole('switch', { name: /Fragen neu/ })).toBeNull()
    expect((screen.getByLabelText('Freigabe') as HTMLInputElement).disabled).toBe(false)
    fireEvent.change(screen.getByLabelText('Abgabefrist'), {
      target: { value: '2027-01-14T08:00' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await screen.findByText('Übersicht')
    const arg = (update.mock.calls[0] as unknown as [Record<string, unknown>])[0]
    expect(arg.dueAt).toEqual(new Date(2027, 0, 14, 8, 0))
    expect(arg).not.toHaveProperty('courseListId')
    expect(arg).not.toHaveProperty('questions')
  })

  it('jemand hat angefangen: Freigabe bleibt', async () => {
    const update = renderEdit({ ...base, started: true }, new Date(2027, 0, 7, 14, 0))
    const release = (await screen.findByLabelText('Freigabe')) as HTMLInputElement
    expect(release.disabled).toBe(true)
    expect(screen.getByText(/schon jemand angefangen/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    await screen.findByText('Übersicht')
    const arg = (update.mock.calls[0] as unknown as [{ releaseAt: Date }])[0]
    expect(arg.releaseAt.toISOString()).toBe(base.releaseAt)
  })
})
