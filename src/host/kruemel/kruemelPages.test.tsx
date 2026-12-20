import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import type { AssignmentDetail, AssignmentSummary, KruemelStudent } from '../../lib/kruemel'
import type { StoredQuiz } from '../../lib/quizzes'
import { AssignmentPage } from './AssignmentPage'
import { AssignmentsPage } from './AssignmentsPage'
import { AssignPage } from './AssignPage'
import { CardPrintPage } from './CardPrintPage'
import { KruemelCards } from './KruemelCards'

const quiz: StoredQuiz = {
  id: 'quiz1',
  title: 'Brüche',
  tags: [],
  settings: {},
  questions: [{ id: 'q', type: 'truefalse', prompt: 'x', correct: true } as never],
  updatedAt: '',
}
const courses = [
  { id: 'c1', name: '7a', members: ['Lena M.', 'Tom K.'], updatedAt: '' },
  { id: 'c2', name: '7b', members: ['Ali B.'], updatedAt: '' },
]
const students: KruemelStudent[] = [
  { id: 's1', name: 'Lena M.', cardCode: 'K7M2X9PQ', cardIssuedAt: '', active: true, devices: 2 },
  { id: 's2', name: 'Tom K.', cardCode: 'ABCDEFGH', cardIssuedAt: '', active: true, devices: 0 },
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

describe('Krümel-Karten', () => {
  it('zeigt Codes und Anmeldungen; neue Karte mit Rückfrage', async () => {
    const newCard = vi.fn(async () => 'ZZZZ2222')
    vi.spyOn(window, 'confirm').mockReturnValue(true)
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
    const lena = (await screen.findByText('Lena M.')).closest('tr')!
    expect(within(lena).getByText('K7M2-X9PQ')).toBeTruthy()
    expect(within(lena).getByText('auf 2 Geräten angemeldet')).toBeTruthy()
    expect(screen.getByText(/Alt \(nicht mehr in der Liste\)/)).toBeTruthy()
    fireEvent.click(within(lena).getByRole('button', { name: 'Neue Karte' }))
    expect(await within(lena).findByText('ZZZZ-2222')).toBeTruthy()
    expect(within(lena).getByText('nicht angemeldet')).toBeTruthy()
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
    expect(screen.getByRole('article', { name: 'Karte von Tom K.' })).toBeTruthy()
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

  it('Liste gruppiert nach läuft / geplant / abgelaufen', async () => {
    render(
      <MemoryRouter>
        <AssignmentsPage
          now={new Date('2027-01-10T00:00:00Z')}
          api={{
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
    expect(within(running).getByText('HA 1')).toBeTruthy()
    expect(within(running).getByText(/18 \/ 24 erledigt/)).toBeTruthy()
    expect(within(running).getByText(/⌀ 75 %/)).toBeTruthy()
    expect(within(screen.getByRole('region', { name: 'Geplant' })).getByText('HA 2')).toBeTruthy()
    expect(
      within(screen.getByRole('region', { name: 'Abgelaufen' })).getByText('HA 3'),
    ).toBeTruthy()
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
      rows: [
        {
          student: { id: 's1', name: 'Lena M.', active: true },
          status: 'late',
          score: 1,
          finishedAt: '2027-01-12T09:00:00Z',
          cells: [{ kind: 'closed', attempts: 2, best: 1 }],
        },
        {
          student: { id: 's2', name: 'Tom K.', active: true },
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
    const lena = (await screen.findByText('Lena M.')).closest('tr')!
    expect(within(lena).getByText('verspätet')).toBeTruthy()
    expect(within(lena).getByText('100 %')).toBeTruthy()
    expect(within(lena).getByLabelText('richtig im 2. Versuch').textContent).toContain('✓ (2)')
    const tom = screen.getByText('Tom K.').closest('tr')!
    expect(within(tom).getByText('fehlt')).toBeTruthy()
    expect(screen.getByText(/1 \/ 2 erledigt/)).toBeTruthy()
  })
})
