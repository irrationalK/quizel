import type { QuestionLogic } from '../types'
import { pinCheck } from './check'
import { pinKey } from './distribution'
import { pinPublicPart } from './publicPart'
import {
  fromUnit,
  pinAnswerSchema,
  pinSchema,
  type PinAnswer,
  type PinPublic,
  type PinQuestion,
} from './schema'

const round4 = (n: number) => Math.round(n * 10000) / 10000

export const pinLogic: QuestionLogic<PinQuestion, PinPublic, PinAnswer> = {
  type: 'pin',
  label: 'Anpinnen',
  description: 'Punkte auf einem Graphen oder Bild setzen',
  schema: pinSchema as never,
  answerSchema: pinAnswerSchema,
  publicPart: pinPublicPart,
  check: pinCheck,
  // gleiche Rasterzelle pro Antwort nur einmal zählen
  distributionKeys: (a, data) => [
    ...new Set(a.pins.slice(0, data.maxPins).map((p) => pinKey(data.board, p))),
  ],
  teamHint: (answers, data) => ({
    pins: answers.flatMap((a) =>
      a.pins.slice(0, data.maxPins).map((p) => ({ x: round4(p.x), y: round4(p.y) })),
    ),
  }),
  solution: (q) => q.targets,
  hasAnswer: true,
  scored: true,
  template: (id) => ({
    id,
    type: 'pin',
    prompt: '',
    board: { kind: 'graph', viewport: [-5, 5, -5, 5], functions: [{ term: 'x^2 - 2' }] },
    targets: [{ x: 0, y: -2, dx: 0.3, dy: 0.3 }],
    maxPins: 1,
  }),
  sampleAnswer(q, correct, random) {
    const exact = q.targets.map((t) => ({
      x: t.x + (random() - 0.5) * t.dx,
      y: t.y + (random() - 0.5) * t.dy,
    }))
    if (correct) return { pins: q.targets.map((t) => ({ x: t.x, y: t.y })) }
    // typischer Fehler: ein Ziel verfehlt (z. B. Punkt daneben gesetzt)
    const miss = Math.floor(random() * exact.length)
    const t = q.targets[miss]
    const pins = exact.map((p, i) => (i === miss ? { x: t.x + 3 * t.dx, y: t.y - 3 * t.dy } : p))
    return { pins: pins.length > 1 && random() < 0.4 ? pins.filter((_, i) => i !== miss) : pins }
  },
  randomAnswer(data, random) {
    const n = 1 + Math.floor(random() * data.maxPins)
    return {
      pins: Array.from({ length: n }, () => fromUnit(data.board, random(), random())),
    }
  },
}
