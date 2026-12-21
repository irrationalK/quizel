import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import type { CourseList } from '../../core/courses'
import type { TeamPreset, TeamSpec } from '../../core/teams'
import { TeamPresetsPage } from './TeamPresetsPage'

const store: TeamPreset[] = []
const saveTeamPreset = vi.fn(
  async (p: { id?: string; name: string; teams: readonly TeamSpec[] }) => {
    const saved = {
      id: p.id ?? `p${store.length + 1}`,
      name: p.name,
      teams: p.teams.map((t) => ({ ...t, members: t.members ?? [] })),
      updatedAt: '',
    }
    store.push(saved)
    return saved
  },
)

const courses: CourseList[] = []
const saveCourseList = vi.fn(
  async (c: { id?: string; name: string; members: readonly string[] }) => {
    const saved = {
      id: c.id ?? `c${courses.length + 1}`,
      name: c.name,
      members: [...c.members],
      updatedAt: '',
    }
    courses.push(saved)
    return saved
  },
)
vi.mock('../../lib/courseLists', () => ({
  listCourseLists: async () => [...courses],
  saveCourseList: (c: never) => saveCourseList(c),
  deleteCourseList: async () => {},
}))

vi.mock('../../lib/teamPresets', () => ({
  listTeamPresets: async () => [...store],
  saveTeamPreset: (p: never) => saveTeamPreset(p),
  deleteTeamPreset: async () => {},
}))

describe('Team-Listen', () => {
  it('neue Liste anlegen: Fehler verständlich, dann speichern', async () => {
    render(
      <MemoryRouter initialEntries={['/?art=team']}>
        <TeamPresetsPage />
      </MemoryRouter>,
    )
    expect(await screen.findByText('Noch keine Team-Listen.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '+ Neue Team-Liste' }))
    fireEvent.click(screen.getByRole('button', { name: 'Team 4 entfernen' }))
    fireEvent.click(screen.getByRole('button', { name: 'Team 3 entfernen' }))
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('Bitte gib der Liste einen Namen.')).toBeTruthy()
    expect(screen.getByText('Team 1: Es fehlen Kürzel.')).toBeTruthy()
    expect(saveTeamPreset).not.toHaveBeenCalled()

    fireEvent.change(screen.getByLabelText('Name der Liste'), { target: { value: 'EF Mathe' } })
    const [codes1, codes2] = screen.getAllByRole('textbox', { name: /Kürzel/ })
    fireEvent.change(codes1, { target: { value: 'AB, CD\nEF' } })
    fireEvent.change(codes2, { target: { value: 'GH; ab' } })
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('Team 2: Das Kürzel „ab“ steht schon bei Team 1.')).toBeTruthy()

    fireEvent.change(codes2, { target: { value: 'GH, IJ' } })
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('„EF Mathe“ wurde gespeichert.')).toBeTruthy()
    expect(saveTeamPreset).toHaveBeenCalledWith({
      name: 'EF Mathe',
      teams: [
        { name: 'Füchse', color: 'red', icon: 'fox', members: ['AB', 'CD', 'EF'] },
        { name: 'Wale', color: 'blue', icon: 'whale', members: ['GH', 'IJ'] },
      ],
    })
    expect(await screen.findByText('2 Teams · 5 Kürzel')).toBeTruthy()
  })

  it('Kursliste anlegen: ein Name pro Zeile', async () => {
    render(
      <MemoryRouter>
        <TeamPresetsPage />
      </MemoryRouter>,
    )
    expect(await screen.findByText('Noch keine Kurslisten.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '+ Neue Kursliste' }))
    fireEvent.change(screen.getByLabelText('Name der Liste'), { target: { value: 'EF Mathe' } })
    const names = screen.getByLabelText('Namen (0)')
    fireEvent.change(names, { target: { value: 'Albert E.\nCarl G.\nalbert e.' } })
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('„albert e.“ steht doppelt in der Liste.')).toBeTruthy()
    expect(saveCourseList).not.toHaveBeenCalled()

    fireEvent.change(names, { target: { value: 'Albert E.\nCarl G.\n\nAlan T.' } })
    expect(screen.getByLabelText('Namen (3)')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Speichern' }))
    expect(await screen.findByText('„EF Mathe“ wurde gespeichert.')).toBeTruthy()
    expect(saveCourseList).toHaveBeenCalledWith({
      name: 'EF Mathe',
      members: ['Albert E.', 'Carl G.', 'Alan T.'],
    })
    expect(await screen.findByText('3 Namen')).toBeTruthy()
  })
})
