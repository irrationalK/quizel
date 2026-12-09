import { QUESTION_LOGIC } from '../questions/logicRegistry'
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

  it('alle 11 Aufgabentypen sind verfügbar', () => {
    for (const type of Object.keys(QUESTION_LOGIC))
      expect(QUESTION_LOGIC[type as never]).toBeTruthy()
    expect(Object.keys(QUESTION_LOGIC)).toHaveLength(11)
  })

  it('Fehlermeldungen nennen den Aufgabentyp', () => {
    const r = parseQuizFile({ ...valid, questions: [{ id: 'x', type: 'slider', prompt: '' }] })
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.errors[0]).toMatch(/^Frage 1 \(Schieberegler\): Feld „min“/)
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

describe('Medien in Fragen', () => {
  const withMedia = (media: unknown) => ({
    ...valid,
    questions: [{ id: 'q1', type: 'truefalse', prompt: 'A', correct: true, media }],
  })
  const graph = (term: string) => ({
    kind: 'graph',
    viewport: [-3, 3, -2, 4],
    functions: [{ term }],
  })

  it('akzeptiert gültige Graphen', () => {
    expect(parseQuizFile(withMedia(graph('x^4 - 2*x^2'))).ok).toBe(true)
    expect(parseQuizFile(withMedia(graph('2 sin(x) + ln(x)'))).ok).toBe(true)
  })

  it('lehnt ungültige Terme mit deutscher Meldung ab', () => {
    for (const term of ['x^', 'y + 1', 'import(1)', 'f(x)']) {
      const r = parseQuizFile(withMedia(graph(term)))
      expect(r.ok, term).toBe(false)
      if (!r.ok) expect(r.errors.join(' ')).toContain('term')
    }
  })

  it('lehnt einen verdrehten Ausschnitt ab', () => {
    const r = parseQuizFile(withMedia({ ...graph('x'), viewport: [3, -3, -2, 4] }))
    expect(r.ok).toBe(false)
  })

  it('erlaubt Bilder nur aus der App oder aus Supabase Storage', () => {
    const image = (src: string) => withMedia({ kind: 'image', src, alt: 'Bild' })
    expect(parseQuizFile(image('examples/parabel.png')).ok).toBe(true)
    expect(
      parseQuizFile(image('https://abcdefgh.supabase.co/storage/v1/object/public/images/q1.png'))
        .ok,
    ).toBe(true)
    expect(parseQuizFile(image('https://example.org/bild.png')).ok).toBe(false)
    expect(parseQuizFile(image('../geheim.png')).ok).toBe(false)
    expect(parseQuizFile(image('javascript:alert(1)')).ok).toBe(false)
  })
})
