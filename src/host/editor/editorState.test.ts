import { describe, expect, it } from 'vitest'
import { parseQuestion } from '../../core/quizSchema'
import type { QuestionType } from '../../core/types'
import { QUESTION_LOGIC } from '../../questions/logicRegistry'
import {
  addQuestion,
  duplicateQuestion,
  moveQuestion,
  newQuestionId,
  insertQuestion,
  removeQuestion,
  validateQuiz,
  friendlyIssue,
  type EditorQuiz,
} from './editorState'

const empty: EditorQuiz = { title: 'Test', description: '', tags: [], settings: {}, questions: [] }

describe('Editor-Zustand', () => {
  it('Vorlagen aller Typen sind gültige Fragen', () => {
    for (const type of Object.keys(QUESTION_LOGIC) as QuestionType[]) {
      const q = QUESTION_LOGIC[type]!.template('x1')
      const r = parseQuestion(q, 0)
      expect(r.ok ? [] : r.errors, type).toEqual([])
    }
    expect(Object.keys(QUESTION_LOGIC)).toHaveLength(11)
  })

  it('neue IDs sind eindeutig', () => {
    let n = 0
    const random = () => [0.5, 0.5, 0.7][n++ % 3]
    const a = newQuestionId([], random)
    const b = newQuestionId([{ id: a }], random)
    expect(b).not.toBe(a)
  })

  it('fügt ein, dupliziert, verschiebt und löscht', () => {
    let { quiz } = addQuestion(empty, 'mc')
    const r = addQuestion(quiz, 'truefalse')
    quiz = r.quiz
    expect(r.index).toBe(1)
    // nach Frage 1 einfügen
    const r2 = addQuestion(quiz, 'poll', 0)
    expect(r2.index).toBe(1)
    quiz = r2.quiz
    expect(quiz.questions.map((q) => q.type)).toEqual(['mc', 'poll', 'truefalse'])

    quiz = duplicateQuestion(quiz, 0)
    expect(quiz.questions.map((q) => q.type)).toEqual(['mc', 'mc', 'poll', 'truefalse'])
    expect(quiz.questions[1].id).not.toBe(quiz.questions[0].id)
    // tiefe Kopie
    ;(quiz.questions[1].options as { text: string }[])[0].text = 'geändert'
    expect((quiz.questions[0].options as { text: string }[])[0].text).toBe('Antwort A')

    quiz = moveQuestion(quiz, 3, 0)
    expect(quiz.questions.map((q) => q.type)).toEqual(['truefalse', 'mc', 'mc', 'poll'])
    expect(moveQuestion(quiz, 0, -1)).toBe(quiz)

    const removed = quiz.questions[1]
    quiz = removeQuestion(quiz, 1)
    expect(quiz.questions.map((q) => q.type)).toEqual(['truefalse', 'mc', 'poll'])
    quiz = insertQuestion(quiz, removed, 1)
    expect(quiz.questions[1]).toBe(removed)
  })

  it('prüft wie der Import und ordnet Fehler den Fragen zu', () => {
    let { quiz } = addQuestion({ ...empty, title: ' ' }, 'mc')
    quiz = addQuestion(quiz, 'truefalse').quiz
    const mc = quiz.questions[0] as unknown as { options: { correct: boolean }[] }
    mc.options[0].correct = false
    const issues = validateQuiz(quiz)
    expect(issues.quiz).toEqual(['Titel fehlt.'])
    expect(issues.questions[0]).toContain('Antworten: Mindestens eine Antwort muss richtig sein.')
    expect(issues.questions[1]).toEqual([])
    expect(issues.count).toBe(2)
    expect(validateQuiz(empty).quiz).toContain('Das Quiz braucht mindestens eine Frage.')
  })

  it('übersetzt Feldpfade in verständliche Namen', () => {
    expect(friendlyIssue('Feld „options[2].text“: Antworttext fehlt.')).toBe(
      'Antwort B: Antworttext fehlt.',
    )
    expect(friendlyIssue('Feld „media.functions[1].term“: Unbekannte Funktion.')).toBe(
      'Funktion 1: Unbekannte Funktion.',
    )
    expect(friendlyIssue('Feld „errorLine“: zu groß')).toBe('Feld „errorLine“: zu groß')
    expect(friendlyIssue('Antworttext fehlt.')).toBe('Antworttext fehlt.')
  })
})
