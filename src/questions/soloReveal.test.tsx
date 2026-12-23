import { render } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { buildPublicQuestion } from '../core/hostFlow'
import { parseQuizJson } from '../core/quizSchema'
import { resolveSettings } from '../core/settings'
import { getLogicFor } from './logicRegistry'
import { getModule } from './registry'

const parsed = parseQuizJson(readFileSync('quizzes/examples/alle-aufgabentypen.json', 'utf8'))
if (!parsed.ok) throw new Error(parsed.errors.join('\n'))
const questions = parsed.value.questions.filter((q) => getLogicFor(q).hasAnswer)

/** Hausaufgabe (Lernkrümel): Lösung und eigene Antwort, aber keine Stimmen anderer */
describe('Auflösung nur mit eigener Antwort (solo)', () => {
  it.each(questions.map((q) => [q.type, q] as const))('%s ohne Stimmenzahlen', (type, q) => {
    const logic = getLogicFor(q)
    const pub = buildPublicQuestion(q, 0, resolveSettings({}), logic)
    const answer = logic.sampleAnswer(q, false, () => 0.3)
    const mod = getModule(type)!
    const keys = mod.distributionKeys(answer as never, pub.data as never)
    const { container } = render(
      <mod.RevealView
        question={pub}
        data={pub.data}
        reveal={{
          index: 0,
          solution: logic.solution(q as never),
          distribution: { counts: Object.fromEntries(keys.map((k) => [k, 1])), total: 1 },
          correctShare: 1,
        }}
        myAnswer={answer}
        compact
        solo
      />,
    )
    expect(container.textContent).not.toMatch(/Stimme|100\s?%/)
    expect(container.querySelector('.grow-x, .grow-y')).toBeNull()
    expect(container.textContent).not.toBe('')
  })
})
