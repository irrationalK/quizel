import { describe, expect, it } from 'vitest'
import type { BaseQuestion } from '../types'
import { getLogic } from '../../questions/logicRegistry'
import { gradeAttempt } from './grade'

const mc = {
  id: 'q1',
  type: 'mc',
  prompt: 'Welche?',
  multi: false,
  explanation: 'Weil …',
  options: [
    { id: 'a', text: 'A', correct: true },
    { id: 'b', text: 'B', correct: false, feedback: 'Vorzeichen!' },
  ],
} as unknown as BaseQuestion
const poll = {
  id: 'q2',
  type: 'poll',
  prompt: 'Wie sicher?',
  options: [{ id: 'a', text: 'sehr' }],
} as unknown as BaseQuestion
const slide = { id: 'q3', type: 'slide', prompt: 'Merke' } as unknown as BaseQuestion

describe('gradeAttempt', () => {
  it('richtig im 1. Versuch: abgeschlossen mit Lösung', () => {
    const r = gradeAttempt(mc, { selected: ['a'] }, [], getLogic('mc'))
    expect(r).toMatchObject({ ok: true, attempt: 1, correctness: 1, closed: true })
    expect(r.ok && r.reveal).toEqual({ solution: ['a'], explanation: 'Weil …' })
  })

  it('falsch im 1. Versuch: Rückmeldung, noch offen; 2. Versuch schließt', () => {
    const r1 = gradeAttempt(mc, { selected: ['b'] }, [], getLogic('mc'))
    expect(r1).toMatchObject({ ok: true, correctness: 0, feedback: 'Vorzeichen!', closed: false })
    const r2 = gradeAttempt(
      mc,
      { selected: ['b'] },
      [{ attempt: 1, closed: false }],
      getLogic('mc'),
    )
    expect(r2).toMatchObject({ ok: true, attempt: 2, closed: true })
  })

  it('kein 3. Versuch und nichts nach Abschluss', () => {
    const two = [
      { attempt: 1, closed: false },
      { attempt: 2, closed: true },
    ]
    expect(gradeAttempt(mc, { selected: ['a'] }, two, getLogic('mc'))).toEqual({
      ok: false,
      error: 'question_closed',
    })
    expect(
      gradeAttempt(mc, { selected: ['a'] }, [{ attempt: 1, closed: true }], getLogic('mc')),
    ).toEqual({ ok: false, error: 'question_closed' })
  })

  it('ungültige Antwort verbraucht keinen Versuch', () => {
    expect(gradeAttempt(mc, { selected: 'a' }, [], getLogic('mc'))).toEqual({
      ok: false,
      error: 'answer_invalid',
    })
  })

  it('Umfrage: keine Wertung, sofort abgeschlossen; Infofolie: keine Antwort', () => {
    expect(gradeAttempt(poll, { selected: ['a'] }, [], getLogic('poll'))).toMatchObject({
      ok: true,
      correctness: null,
      closed: true,
    })
    expect(gradeAttempt(slide, {}, [], getLogic('slide'))).toEqual({
      ok: false,
      error: 'no_answer',
    })
  })
})
