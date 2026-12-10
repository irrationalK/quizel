import { describe, expect, it } from 'vitest'
import { getLogicFor } from '../questions/logicRegistry'
import type { QuestionLogic } from '../questions/types'
import { nextPhase, skipPhase, type Phase } from './gameFlow'
import { resolveSettings } from './settings'
import type { BaseQuestion } from './types'

const questions: BaseQuestion[] = [
  { id: 'q1', type: 'mc', prompt: '' },
  { id: 'q2', type: 'truefalse', prompt: '' },
]

const ctx = (partial = {}) => ({
  questions,
  // frühere Standards ausdrücklich, damit die Rangliste nach jeder Frage geprüft wird
  settings: resolveSettings({ showLeaderboard: 'every', speedPoints: true, ...partial }),
  logicFor: getLogicFor,
})

function walk(partial = {}): string[] {
  const c = ctx(partial)
  let p: Phase = { status: 'lobby', index: -1, round: 1 }
  const seen: string[] = []
  for (let i = 0; i < 20 && p.status !== 'finished'; i++) {
    p = nextPhase(p, c)
    seen.push(`${p.status}:${p.index}`)
  }
  return seen
}

describe('nextPhase', () => {
  it('Rangliste nach jeder Frage (außer der letzten)', () => {
    expect(walk()).toEqual([
      'question:0',
      'closed:0',
      'reveal:0',
      'leaderboard:0',
      'question:1',
      'closed:1',
      'reveal:1',
      'finished:1',
    ])
  })

  it('Rangliste nur am Ende bzw. ohne Punkte: direkt weiter', () => {
    const expected = [
      'question:0',
      'closed:0',
      'reveal:0',
      'question:1',
      'closed:1',
      'reveal:1',
      'finished:1',
    ]
    expect(walk({ showLeaderboard: 'end' })).toEqual(expected)
    expect(walk({ scoring: false })).toEqual(expected)
  })

  it('Infofolien haben keinen Antwortteil', () => {
    const slideLogic = { hasAnswer: false } as QuestionLogic
    const c = {
      ...ctx(),
      logicFor: (q: BaseQuestion) => (q.id === 'q1' ? slideLogic : getLogicFor(q)),
    }
    expect(nextPhase({ status: 'question', index: 0, round: 1 }, c)).toEqual({
      status: 'question',
      index: 1,
      round: 1,
    })
  })

  it('Überspringen geht zur nächsten Frage bzw. zum Ende', () => {
    expect(skipPhase({ status: 'question', index: 0, round: 1 }, ctx())).toEqual({
      status: 'question',
      index: 1,
      round: 1,
    })
    expect(skipPhase({ status: 'question', index: 1, round: 1 }, ctx()).status).toBe('finished')
  })
})
