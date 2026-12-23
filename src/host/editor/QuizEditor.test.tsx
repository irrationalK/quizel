import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { QuizEditor } from './EditorPage'
import { createQuestion, type EditorQuiz } from './editorState'
import { parseQuizJson } from '../../core/quizSchema'

const download = vi.hoisted(() => vi.fn())
vi.mock('../library/download', async (orig) => ({
  ...(await orig<typeof import('../library/download')>()),
  downloadFile: download,
}))

function setup() {
  const quiz: EditorQuiz = {
    title: 'Mein Quiz',
    description: '',
    tags: [],
    settings: {},
    questions: [createQuestion('mc', [])],
  }
  const save = vi.fn(async (_q: EditorQuiz) => undefined)
  render(
    <MemoryRouter>
      <QuizEditor id="x" load={async () => structuredClone(quiz)} save={save} />
    </MemoryRouter>,
  )
  return { save }
}

/** Duplizieren bzw. Löschen im Menü der Frage */
function questionAction(n: number, item: string) {
  fireEvent.click(screen.getByRole('button', { name: `Aktionen für Frage ${n}` }))
  fireEvent.click(screen.getByRole('menuitem', { name: item }))
}

describe('Quiz-Editor', () => {
  it('bearbeitet eine Frage und speichert automatisch', async () => {
    const { save } = setup()
    const answerA = await screen.findByLabelText('Antwort A')
    expect(screen.getByText(/^Gespeichert/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Aufgabentext'), {
      target: { value: 'Was ist $2+2$?' },
    })
    fireEvent.change(answerA, { target: { value: '4' } })
    expect(screen.getByText('Ungespeichert …')).toBeTruthy()
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1), { timeout: 3000 })
    const saved = save.mock.calls[0][0]
    expect(saved.questions[0].prompt).toBe('Was ist $2+2$?')
    expect((saved.questions[0].options as { text: string }[])[0].text).toBe('4')
    await waitFor(() => expect(screen.getByText(/^Gespeichert/)).toBeTruthy())
  })

  it('exportiert das Quiz als JSON-Datei', async () => {
    setup()
    const answerA = await screen.findByLabelText('Antwort A')
    fireEvent.change(answerA, { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Weitere Aktionen' }))
    expect(
      (screen.getByRole('menuitem', { name: 'Als Datei exportieren' }) as HTMLButtonElement)
        .disabled,
    ).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Weitere Aktionen' }))
    fireEvent.change(answerA, { target: { value: '4' } })
    expect(screen.getByText(/bereit ✓/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Weitere Aktionen' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Als Datei exportieren' }))
    expect(download).toHaveBeenCalledTimes(1)
    const [name, content] = download.mock.calls[0] as [string, string]
    expect(name).toBe('mein-quiz.quizel.json')
    const parsed = parseQuizJson(content)
    expect(parsed.ok).toBe(true)
    if (parsed.ok) expect(parsed.value.title).toBe('Mein Quiz')
  })

  it('Frage ohne Zeitlimit', async () => {
    const { save } = setup()
    await screen.findByLabelText('Antwort A')
    fireEvent.change(screen.getByLabelText('Antwort A'), { target: { value: '4' } })
    fireEvent.change(screen.getByLabelText('Zeitlimit (Sekunden)'), { target: { value: '45' } })
    fireEvent.click(screen.getByRole('switch', { name: /ohne Zeitlimit/ }))
    expect(screen.queryByLabelText('Zeitlimit (Sekunden)')).toBeNull()
    await waitFor(() => expect(save).toHaveBeenCalled(), { timeout: 3000 })
    expect(save.mock.calls.at(-1)![0].questions[0].timeLimit).toBeNull()
    // wieder aus: Standardzeit
    fireEvent.click(screen.getByRole('switch', { name: /ohne Zeitlimit/ }))
    expect(screen.getByLabelText('Zeitlimit (Sekunden)')).toBeTruthy()
    await waitFor(() => expect(save).toHaveBeenCalledTimes(2), { timeout: 3000 })
    expect('timeLimit' in save.mock.calls[1][0].questions[0]).toBe(false)
  })

  it('zeigt Probleme an und sperrt den Spielstart', async () => {
    setup()
    fireEvent.change(await screen.findByLabelText('Antwort A'), { target: { value: '' } })
    expect(screen.getByText('Antwort A: Antworttext fehlt.')).toBeTruthy()
    expect(
      (screen.getByRole('button', { name: 'Spiel starten' }) as HTMLButtonElement).disabled,
    ).toBe(true)
    // Einzelwahl: eine andere Antwort als richtig markieren
    fireEvent.click(screen.getByLabelText(/Antwort B ist richtig/))
    expect((screen.getByLabelText(/Antwort B ist richtig/) as HTMLInputElement).checked).toBe(true)
    expect((screen.getByLabelText(/Antwort A ist richtig/) as HTMLInputElement).checked).toBe(false)
  })

  it('fügt Fragen hinzu, dupliziert und löscht sie', async () => {
    setup()
    await screen.findByLabelText('Antwort A')
    fireEvent.click(screen.getByRole('button', { name: '+ Frage hinzufügen' }))
    const dialog = screen.getByRole('dialog', { hidden: true })
    fireEvent.click(
      within(dialog).getByRole('button', { name: /Richtig oder falsch/, hidden: true }),
    )
    expect(screen.getByRole('heading', { name: /Frage 2/ })).toBeTruthy()
    const list = screen.getByRole('navigation', { name: 'Fragen' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)

    questionAction(2, 'Duplizieren')
    expect(screen.getByRole('heading', { name: /Frage 3/ })).toBeTruthy()
    expect(within(list).getAllByRole('listitem')).toHaveLength(3)

    // Löschen ohne Rückfrage, dafür kurz „Rückgängig“
    questionAction(3, 'Löschen')
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByText('Frage 3 gelöscht.')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Rückgängig' }))
    expect(within(list).getAllByRole('listitem')).toHaveLength(3)
    expect(screen.queryByRole('button', { name: 'Rückgängig' })).toBeNull()
    questionAction(3, 'Löschen')
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)

    // Reihenfolge per Pfeil
    fireEvent.click(screen.getByRole('button', { name: 'Frage 2 nach oben' }))
    expect(within(list).getAllByRole('listitem')[0].textContent).toContain('Richtig oder falsch')
  })

  it('zeigt zugeklappte Bereiche mit Kurzfassung', async () => {
    setup()
    await screen.findByLabelText('Antwort A')
    const more = screen.getByText('Weitere Angaben').closest('details')!
    expect(more.open).toBe(false)
    expect(more.querySelector('summary')!.textContent).toContain('30 s · 1.000 Punkte')
    fireEvent.change(screen.getByLabelText('Zeitlimit (Sekunden)'), { target: { value: '60' } })
    fireEvent.change(screen.getByLabelText('Themen'), { target: { value: 'Nullstellen' } })
    expect(more.querySelector('summary')!.textContent).toContain(
      '60 s · 1.000 Punkte · Nullstellen',
    )
    const media = screen.getByText('Graph oder Bild', { selector: 'summary span' })
    expect(media.closest('summary')!.textContent).toContain('ohne')
  })

  it('schmaler Bildschirm: Vorschau als Fenster über die Leiste unten', async () => {
    window.matchMedia = ((query: string) => ({
      matches: query === '(max-width: 760px)',
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })) as never
    try {
      setup()
      await screen.findByLabelText('Antwort A')
      expect(screen.queryByTitle('Vorschau Handy')).toBeNull()
      expect(screen.getAllByRole('button', { name: 'Testen' })).toHaveLength(1)
      fireEvent.click(screen.getByRole('button', { name: 'Vorschau' }))
      expect(screen.getByTitle('Vorschau Handy')).toBeTruthy()
    } finally {
      // @ts-expect-error -- jsdom hat kein matchMedia
      delete window.matchMedia
    }
  })
})
