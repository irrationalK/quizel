import { describe, expect, it } from 'vitest'
import type { QuizSummary } from '../../lib/quizzes'
import { slugify } from './download'
import { filterQuizzes } from './filterQuizzes'

const quiz = (title: string, tags: string[], description: string | null = null): QuizSummary => ({
  id: title,
  title,
  description,
  tags,
  questionCount: 1,
  updatedAt: '2026-12-01T00:00:00Z',
  folderId: null,
})

describe('filterQuizzes', () => {
  const all = [
    quiz('Ganzrationale Funktionen', ['EF', 'Symmetrie']),
    quiz('Bruchrechnung', ['6'], 'Wiederholung'),
  ]
  it('leere Suche zeigt alles', () => {
    expect(filterQuizzes(all, '  ')).toHaveLength(2)
  })
  it('findet über Tags und Beschreibung', () => {
    expect(filterQuizzes(all, 'symmetrie').map((q) => q.title)).toEqual([
      'Ganzrationale Funktionen',
    ])
    expect(filterQuizzes(all, 'wiederholung').map((q) => q.title)).toEqual(['Bruchrechnung'])
  })
  it('alle Wörter müssen passen', () => {
    expect(filterQuizzes(all, 'ef funktionen')).toHaveLength(1)
    expect(filterQuizzes(all, 'ef bruch')).toHaveLength(0)
  })
})

describe('slugify', () => {
  it('erzeugt einfache Dateinamen', () => {
    expect(slugify('Ganzrationale Funktionen – Übung')).toBe('ganzrationale-funktionen-uebung')
    expect(slugify('!!!')).toBe('quiz')
  })
})
