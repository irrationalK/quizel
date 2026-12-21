import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Folder } from '../../core/folders'
import type { QuizSummary } from '../../lib/quizzes'
import { HostLibraryPage } from '../HostLibraryPage'
import type { LibraryApi } from './libraryApi'
import { answerConfirm } from '../../test/confirm'

// jsdom kennt showModal/close nicht
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true
  }
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false
  }
})
afterEach(() => vi.restoreAllMocks())

/** Bibliothek im Speicher – verhält sich wie die Datenbank (Löschen hebt den Inhalt an). */
function fakeApi() {
  let n = 0
  const folders: Folder[] = [
    { id: 'ef', parentId: null, name: 'EF' },
    { id: 'fn', parentId: 'ef', name: 'Funktionen' },
  ]
  const quiz = (id: string, title: string, folderId: string | null): QuizSummary => ({
    id,
    title,
    description: null,
    tags: [],
    questionCount: 3,
    updatedAt: '2026-12-10T08:00:00Z',
    folderId,
  })
  const quizzes: QuizSummary[] = [
    quiz('a', 'Grenzverhalten', 'fn'),
    quiz('b', 'Symmetrie', 'ef'),
    quiz('c', 'Bruchrechnung', null),
  ]
  const api: LibraryApi = {
    listQuizzes: async () => quizzes.map((q) => ({ ...q })),
    listFolders: async () => folders.map((f) => ({ ...f })),
    createQuiz: vi.fn(async (content, folderId) => {
      const id = `q${++n}`
      quizzes.push(quiz(id, content.title, folderId))
      return id
    }),
    getQuiz: vi.fn(),
    getQuizDraft: vi.fn(),
    deleteQuiz: vi.fn(),
    moveQuiz: vi.fn(async (id, folderId) => {
      quizzes.find((q) => q.id === id)!.folderId = folderId
    }),
    createFolder: vi.fn(async (name, parentId) => {
      const id = `f${++n}`
      folders.push({ id, name, parentId })
      return id
    }),
    renameFolder: vi.fn(async (id, name) => {
      folders.find((f) => f.id === id)!.name = name
    }),
    moveFolder: vi.fn(async (id, parentId) => {
      folders.find((f) => f.id === id)!.parentId = parentId
    }),
    deleteFolder: vi.fn(async (id) => {
      const f = folders.find((x) => x.id === id)!
      for (const q of quizzes) if (q.folderId === id) q.folderId = f.parentId
      for (const c of folders) if (c.parentId === id) c.parentId = f.parentId
      folders.splice(folders.indexOf(f), 1)
    }),
  }
  return { api, quizzes, folders }
}

function Where() {
  const loc = useLocation()
  return <output data-testid="where">{loc.pathname + loc.search}</output>
}

function renderLibrary(api: LibraryApi, at = '/host') {
  return render(
    <MemoryRouter initialEntries={[at]}>
      <Routes>
        <Route
          path="/host"
          element={
            <>
              <HostLibraryPage api={api} extras={false} />
              <Where />
            </>
          }
        />
        <Route path="/host/quiz/:id" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  )
}

const where = () => screen.getByTestId('where').textContent

/** Menü öffnen und Eintrag wählen */
function choose(menu: string, item: string) {
  fireEvent.click(screen.getByRole('button', { name: menu }))
  fireEvent.click(screen.getByRole('menuitem', { name: item }))
}

describe('Bibliothek mit Ordnern', () => {
  it('zeigt oben Ordner und Quizze der obersten Ebene, Ordner öffnen per Klick', async () => {
    const { api } = fakeApi()
    renderLibrary(api)
    expect(await screen.findByRole('button', { name: /EF/ })).toBeTruthy()
    expect(screen.getByText('Bruchrechnung')).toBeTruthy()
    expect(screen.queryByText('Symmetrie')).toBeNull()
    expect(screen.getByText(/2 Quizze · 1 Ordner/)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /EF/ }))
    expect(where()).toBe('/host?ordner=ef')
    expect(await screen.findByRole('heading', { level: 1, name: /EF/ })).toBeTruthy()
    expect(screen.getByText('Symmetrie')).toBeTruthy()
    expect(screen.queryByText('Bruchrechnung')).toBeNull()

    // Pfad: zurück zur Bibliothek
    const crumbs = screen.getByRole('navigation', { name: 'Ordnerpfad' })
    fireEvent.click(within(crumbs).getByRole('button', { name: 'Bibliothek' }))
    expect(where()).toBe('/host')
  })

  it('neues Quiz und neuer Ordner landen im geöffneten Ordner', async () => {
    const { api, folders } = fakeApi()
    renderLibrary(api, '/host?ordner=ef')
    await screen.findByText('Symmetrie')

    choose('Mehr', '+ Neuer Ordner')
    const dialog = screen.getByRole('dialog', { name: 'Neuer Ordner in „EF“' })
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'funktionen' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Anlegen' }))
    expect(within(dialog).getByRole('alert').textContent).toMatch(/schon einen Ordner/)
    fireEvent.change(within(dialog).getByLabelText('Name'), { target: { value: 'Ableitungen' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Anlegen' }))
    await screen.findByText(/Ordner „Ableitungen“ wurde angelegt/)
    expect(folders.find((f) => f.name === 'Ableitungen')?.parentId).toBe('ef')

    fireEvent.click(screen.getByRole('button', { name: '+ Neues Quiz' }))
    fireEvent.click(screen.getByRole('button', { name: /Leer beginnen/ }))
    await waitFor(() => expect(where()).toMatch(/^\/host\/quiz\/q/))
    expect(api.createQuiz).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Neues Quiz' }),
      'ef',
    )
  })

  const importJson = JSON.stringify({
    format: 'quizel',
    version: 1,
    title: 'Importiert',
    questions: [{ id: 'q1', type: 'truefalse', prompt: 'Wahr?', correct: true }],
  })

  it('Import über „Neues Quiz“ landet im geöffneten Ordner und öffnet den Editor', async () => {
    const { api } = fakeApi()
    renderLibrary(api, '/host?ordner=fn')
    await screen.findByRole('heading', { level: 1, name: 'Funktionen' })
    fireEvent.click(screen.getByRole('button', { name: '+ Neues Quiz' }))
    expect(screen.getByRole('heading', { name: 'Neues Quiz in „Funktionen“' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Mit KI erstellen/ }))
    expect(screen.getByRole('button', { name: 'KI-Anleitung herunterladen' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /andere Möglichkeit/ }))
    fireEvent.click(screen.getByRole('button', { name: /Datei importieren/ }))
    expect(screen.getByRole('heading', { name: 'Quiz in „Funktionen“ importieren' })).toBeTruthy()
    fireEvent.change(screen.getByLabelText('JSON einfügen'), { target: { value: '{"format":1}' } })
    fireEvent.click(screen.getByRole('button', { name: 'Importieren' }))
    expect((await screen.findByRole('alert')).textContent).toMatch(/nicht importiert/)
    fireEvent.change(screen.getByLabelText('JSON einfügen'), { target: { value: importJson } })
    fireEvent.click(screen.getByRole('button', { name: 'Importieren' }))
    await waitFor(() => expect(where()).toMatch(/^\/host\/quiz\/q/))
    expect(api.createQuiz).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Importiert' }),
      'fn',
    )
  })

  it('Datei auf die Bibliothek ziehen importiert ins geöffnete Verzeichnis', async () => {
    const { api } = fakeApi()
    const { container } = renderLibrary(api, '/host?ordner=fn')
    await screen.findByRole('heading', { level: 1, name: 'Funktionen' })
    const root = container.querySelector('div')!
    const file = new File([importJson], 'quiz.quizel.json', { type: 'application/json' })
    const dataTransfer = { types: ['Files'], files: [file] }
    fireEvent.dragOver(root, { dataTransfer })
    expect(screen.getByText('Zum Importieren loslassen')).toBeTruthy()
    fireEvent.drop(root, { dataTransfer })
    await screen.findByText('Das Quiz wurde in „Funktionen“ importiert.')
    expect(screen.queryByText('Zum Importieren loslassen')).toBeNull()
    expect(api.createQuiz).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Importiert' }),
      'fn',
    )
  })

  it('verschiebt ein Quiz über die Ordnerauswahl', async () => {
    const { api, quizzes } = fakeApi()
    renderLibrary(api)
    await screen.findByText('Bruchrechnung')
    choose('Weitere Aktionen für „Bruchrechnung“', 'Verschieben …')
    const dialog = screen.getByRole('dialog')
    expect(
      within(dialog).getByRole('button', { name: /Bibliothek \(oberste Ebene\)/ }),
    ).toHaveProperty('disabled', true)
    fireEvent.click(within(dialog).getByRole('button', { name: 'Funktionen' }))
    await screen.findByText('„Bruchrechnung“ liegt jetzt in „Funktionen“.')
    expect(quizzes.find((q) => q.id === 'c')?.folderId).toBe('fn')
    expect(screen.queryByText('Bruchrechnung')).toBeNull()
  })

  it('Ordner nicht in eigene Unterordner verschiebbar', async () => {
    const { api } = fakeApi()
    renderLibrary(api, '/host?ordner=ef')
    await screen.findByText('Symmetrie')
    choose('Mehr', 'Ordner verschieben …')
    const dialog = screen.getByRole('dialog', { name: '„EF“ verschieben nach …' })
    expect(within(dialog).getByRole('button', { name: 'Funktionen' })).toHaveProperty(
      'disabled',
      true,
    )
    expect(within(dialog).getByRole('button', { name: /EF/ })).toHaveProperty('disabled', true)
  })

  it('Ordner löschen: Inhalt wandert eine Ebene nach oben', async () => {
    const { api, quizzes } = fakeApi()
    renderLibrary(api, '/host?ordner=ef')
    await screen.findByText('Symmetrie')
    choose('Mehr', 'Ordner löschen')
    const ask = await answerConfirm('Ordner „EF“ löschen?', 'Löschen')
    expect(ask.textContent).toContain(
      '1 Quiz und 1 Unterordner darin wandern nach „Bibliothek“ – es geht nichts verloren.',
    )
    await screen.findByText('Ordner „EF“ wurde gelöscht.')
    await waitFor(() => expect(where()).toBe('/host'))
    expect(quizzes.find((q) => q.id === 'b')?.folderId).toBeNull()
    expect(await screen.findByText('Symmetrie')).toBeTruthy()
    expect(screen.getByRole('button', { name: /Funktionen/ })).toBeTruthy()
  })

  it('Listenansicht: Umschalten wird gemerkt, Aktionen bleiben gleich', async () => {
    localStorage.removeItem('quizel.library.view')
    const { api } = fakeApi()
    const view = renderLibrary(api)
    await screen.findByText('Bruchrechnung')
    const grid = screen.getByRole('button', { name: /Kacheln/ })
    expect(grid.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(screen.getByRole('button', { name: /Liste/ }))
    expect(localStorage.getItem('quizel.library.view')).toBe('list')
    const row = screen.getByText('Bruchrechnung').closest('li')!
    expect(within(row).getByRole('button', { name: 'Spiel starten' })).toBeTruthy()
    expect(within(row).getByRole('button', { name: 'Als Hausaufgabe' })).toBeTruthy()
    expect(
      within(row).getByRole('button', { name: 'Weitere Aktionen für „Bruchrechnung“' }),
    ).toBeTruthy()
    view.unmount()
    renderLibrary(api)
    await screen.findByText('Bruchrechnung')
    expect(screen.getByRole('button', { name: /Liste/ }).getAttribute('aria-pressed')).toBe('true')
    localStorage.removeItem('quizel.library.view')
  })

  it('Suche über alle Ordner zeigt, wo ein Quiz liegt', async () => {
    const { api } = fakeApi()
    renderLibrary(api)
    await screen.findByText('Bruchrechnung')
    fireEvent.change(screen.getByLabelText('Suchen (in allen Ordnern)'), {
      target: { value: 'grenz' },
    })
    const card = screen.getByText('Grenzverhalten').closest('li')!
    expect(within(card).getByText(/EF › Funktionen/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Suchen (in allen Ordnern)'), {
      target: { value: 'funk' },
    })
    expect(screen.getByRole('button', { name: /Funktionen.*in EF/ })).toBeTruthy()
  })

  it('unbekannter Ordner in der Adresse → oberste Ebene', async () => {
    const { api } = fakeApi()
    renderLibrary(api, '/host?ordner=gibtsnicht')
    expect(await screen.findByText('Bruchrechnung')).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: 'Quiz-Bibliothek' })).toBeTruthy()
  })
})
