import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import katex from 'katex'
import { describe, expect, it } from 'vitest'
import { parseMathText } from '../math/parseMathText'
import { graphSchema } from './questionBase'
import { parseQuestion, parseQuizFile } from './quizSchema'
import { settingsSchema } from './settings'

/** Die Anleitung für KI-Assistenten (quizzes/KI-ANLEITUNG.md) muss zur App passen. */
const guide = readFileSync(resolve(process.cwd(), 'quizzes/KI-ANLEITUNG.md'), 'utf8')
const blocks = [...guide.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1])

describe('KI-Anleitung', () => {
  it('enthält JSON-Beispiele', () => {
    expect(blocks.length).toBeGreaterThan(15)
  })

  it.each(blocks.map((b, i) => [i + 1, b] as const))('Beispiel %i ist gültig', (_, block) => {
    const value: unknown = JSON.parse(block)
    const obj = value as Record<string, unknown>
    if ('format' in obj) {
      const r = parseQuizFile(value)
      expect(r.ok ? [] : r.errors).toEqual([])
    } else if ('type' in obj) {
      const r = parseQuestion(value, 0)
      expect(r.ok ? [] : r.errors).toEqual([])
    } else if (obj.kind === 'graph') {
      expect(graphSchema.safeParse(value).success).toBe(true)
    } else {
      expect(settingsSchema.safeParse(value).success).toBe(true)
    }
  })

  it('Standard-Einstellungen: Einzelspiel mit Punkten, ohne Schnelligkeit, Rangliste am Ende, freie Namen', () => {
    const settings = JSON.parse(blocks[1]) as Record<string, unknown>
    expect(settings).toEqual({
      scoring: true,
      speedPoints: false,
      showLeaderboard: 'end',
      nicknameMode: 'free',
      defaultTimeLimit: 30,
    })
    const quiz = JSON.parse(blocks[0]) as { settings: unknown }
    expect(quiz.settings).toEqual(settings)
  })

  it('alle Formeln lassen sich mit KaTeX darstellen', () => {
    const strings: string[] = []
    const walk = (v: unknown) => {
      if (typeof v === 'string') strings.push(v)
      else if (Array.isArray(v)) v.forEach(walk)
      else if (v && typeof v === 'object') Object.values(v).forEach(walk)
    }
    blocks.forEach((b) => walk(JSON.parse(b)))
    const formulas = strings.flatMap((s) =>
      parseMathText(s).flatMap((t) => (t.kind === 'math' ? [t.value] : [])),
    )
    expect(formulas.length).toBeGreaterThan(30)
    for (const f of formulas) {
      expect(() => katex.renderToString(f, { throwOnError: true }), f).not.toThrow()
    }
  })

  it('erwähnt alle Aufgabentypen', () => {
    const types = new Set(
      blocks.flatMap((b) => {
        const t = (JSON.parse(b) as { type?: string }).type
        return t ? [t] : []
      }),
    )
    expect([...types].sort()).toEqual([
      'categorize',
      'finderror',
      'match',
      'mc',
      'number',
      'order',
      'pin',
      'poll',
      'slide',
      'slider',
      'truefalse',
    ])
  })
})
