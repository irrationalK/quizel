import { describe, expect, it } from 'vitest'
import { parseQuizFile, parseQuizJson, toQuizFile } from './quizSchema'

const valid = {
  format: 'quizel',
  version: 1,
  title: 'Ganzrationale Funktionen',
  tags: ['EF'],
  settings: { speedPoints: false, defaultTimeLimit: 45 },
  questions: [
    {
      id: 'q1',
      type: 'mc',
      prompt: 'Wie verhält sich $f(x)=-2x^5+x^2$?',
      options: [
        { id: 'a', text: '+∞', correct: false, feedback: 'Vorzeichen!' },
        { id: 'b', text: '−∞', correct: true },
      ],
    },
    { id: 'q2', type: 'truefalse', prompt: 'Aussage', correct: true },
  ],
}

describe('parseQuizFile', () => {
  it('akzeptiert ein gültiges Quiz', () => {
    const r = parseQuizFile(valid)
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.value.questions).toHaveLength(2)
      expect(r.value.settings.defaultTimeLimit).toBe(45)
    }
  })

  it('übersteht Export und erneuten Import', () => {
    const r = parseQuizFile(valid)
    if (!r.ok) throw new Error('ungültig')
    const again = parseQuizFile(JSON.parse(JSON.stringify(toQuizFile(r.value))))
    expect(again).toEqual(r)
  })

  it('nennt Frage-Nr. und Feld bei Fehlern', () => {
    const broken = structuredClone(valid)
    broken.questions[0].options = [broken.questions[0].options![0]]
    const r = parseQuizFile(broken)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors.join('\n')).toMatch(/Frage 1 \(Multiple Choice\): Feld „options“/)
  })

  it('meldet noch nicht unterstützte Aufgabentypen verständlich', () => {
    const r = parseQuizFile({ ...valid, questions: [{ id: 'x', type: 'pin', prompt: '' }] })
    expect(r.ok).toBe(false)
    if (!r.ok)
      expect(r.errors[0]).toBe(
        'Frage 1: Der Aufgabentyp „pin“ (Anpinnen) wird noch nicht unterstützt.',
      )
  })

  it('meldet unbekannte Typen und fehlende Typen', () => {
    const r = parseQuizFile({ ...valid, questions: [{ id: 'x', type: 'quiz' }, { id: 'y' }] })
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.errors).toContain('Frage 1: Unbekannter Aufgabentyp „quiz“.')
      expect(r.errors).toContain('Frage 2: Feld „type“ fehlt.')
    }
  })

  it('verlangt eindeutige Fragen-IDs', () => {
    const r = parseQuizFile({ ...valid, questions: [valid.questions[1], valid.questions[1]] })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors[0]).toMatch(/kommt schon bei Frage 1 vor/)
  })

  it('prüft Format, Version und unbekannte Einstellungen', () => {
    expect(parseQuizFile({ ...valid, format: 'kahoot' }).ok).toBe(false)
    expect(parseQuizFile({ ...valid, version: 2 }).ok).toBe(false)
    expect(parseQuizFile({ ...valid, settings: { tempo: true } }).ok).toBe(false)
  })

  it('meldet Fehler auf Deutsch', () => {
    const r = parseQuizFile({ ...valid, title: 42 })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors[0]).toMatch(/Feld „title“: .*(Ungültig|erwartet)/i)
  })
})

describe('parseQuizJson', () => {
  it('meldet kaputtes JSON', () => {
    const r = parseQuizJson('{ "title": ')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors[0]).toMatch(/kein gültiges JSON/)
  })
})
