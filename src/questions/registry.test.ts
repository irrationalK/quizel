import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseQuizJson } from '../core/quizSchema'
import { QUESTION_LOGIC } from './logicRegistry'
import { QUESTION_MODULES } from './registry'

describe('Registry', () => {
  it('jeder Aufgabentyp hat Logik und Oberfläche', () => {
    expect(Object.keys(QUESTION_MODULES).sort()).toEqual(Object.keys(QUESTION_LOGIC).sort())
    for (const [type, mod] of Object.entries(QUESTION_MODULES)) {
      expect(mod?.type).toBe(type)
      expect(mod?.PlayerView).toBeTypeOf('function')
      expect(mod?.HostView).toBeTypeOf('function')
      expect(mod?.RevealView).toBeTypeOf('function')
    }
  })
})

describe('Beispiel-Quizze', () => {
  const dir = join(__dirname, '../../quizzes/examples')
  const files = readdirSync(dir).filter((f) => f.endsWith('.json'))

  it('gibt es', () => {
    expect(files.length).toBeGreaterThan(0)
  })

  it.each(files)('%s ist gültig und verrät keine Lösung im öffentlichen Teil', (file) => {
    const result = parseQuizJson(readFileSync(join(dir, file), 'utf8'))
    if (!result.ok) throw new Error(result.errors.join('\n'))
    for (const q of result.value.questions) {
      const pub = JSON.stringify(QUESTION_LOGIC[q.type]!.publicPart(q))
      expect(pub).not.toMatch(/"correct"|"feedback/)
    }
  })

  it.each(files)('%s: Zufallsantworten (Lasttest) sind gültige Antworten', (file) => {
    const result = parseQuizJson(readFileSync(join(dir, file), 'utf8'))
    if (!result.ok) throw new Error(result.errors.join('\n'))
    let seed = 1
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
    for (const q of result.value.questions) {
      const logic = QUESTION_LOGIC[q.type]!
      if (!logic.hasAnswer) continue
      for (let i = 0; i < 20; i++) {
        const answer = logic.randomAnswer(logic.publicPart(q), random)
        const parsed = logic.answerSchema.safeParse(answer)
        expect(parsed.success).toBe(true)
        const c = logic.check(q, parsed.data).correctness
        expect(c).toBeGreaterThanOrEqual(0)
        expect(c).toBeLessThanOrEqual(1)
      }
    }
  })
})
