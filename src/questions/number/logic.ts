import { countLabels } from '../shared/teamHint'
import type { NumberValue } from '../../core/parseNumber'
import type { QuestionLogic } from '../types'
import { answerKey, numberCheck, numberSolution } from './check'
import { numberPublicPart } from './publicPart'
import {
  numberAnswerSchema,
  numberSchema,
  type NumberAnswer,
  type NumberPublic,
  type NumberQuestion,
} from './schema'

/** Typische Fehler für simulierte Mitspieler: Vorzeichen, Faktor 2, um 1 verschoben */
function wrongValue(v: NumberValue, random: () => number): NumberValue {
  const r = random()
  const change = (n: number) => (r < 0.4 ? (n === 0 ? 1 : -n) : r < 0.7 ? n * 2 || 2 : n + 1)
  return Array.isArray(v) ? [v[0], change(v[1])] : change(v)
}

function randomInt(random: () => number): number {
  return Math.floor(random() * 11) - 5
}

export const numberLogic: QuestionLogic<NumberQuestion, NumberPublic, NumberAnswer> = {
  type: 'number',
  label: 'Zahleneingabe',
  description: 'Zahlen, Brüche oder Punkte eingeben',
  schema: numberSchema as never,
  answerSchema: numberAnswerSchema,
  publicPart: numberPublicPart,
  check: numberCheck,
  distributionKeys: (a, data) => [answerKey(a, data.unordered)],
  teamHint: (answers, data) => ({
    values: countLabels(
      answers.map((a) => {
        if ('none' in a) return 'keine Lösung'
        const key = answerKey(a, data.unordered)
        // feste Reihenfolge: mit Feldnamen, z. B. „x₁ = 2; x₂ = −2“
        if (data.unordered || a.values.length !== data.fields.length) return key
        return key
          .split('; ')
          .map((part, i) => `${data.fields[i]?.label ?? ''} = ${part}`)
          .join('; ')
      }),
    ),
  }),
  solution: numberSolution,
  hasAnswer: true,
  scored: true,
  template: (id) => ({
    id,
    type: 'number',
    prompt: '',
    fields: [{ label: 'x', kind: 'number' }],
    solution: [0],
  }),
  sampleAnswer(q, correct, random) {
    if (q.solution.length === 0) {
      if (correct) return { none: true }
      return { values: q.fields.map((f) => (f.kind === 'point' ? [1, 0] : 1)) }
    }
    if (correct) return { values: [...q.solution] }
    if (q.allowNone && random() < 0.2) return { none: true }
    // ein Feld falsch (typischer Fehler), Rest richtig
    const wrongAt = Math.floor(random() * q.solution.length)
    return {
      values: q.solution.map((v, i) => (i === wrongAt ? wrongValue(v, random) : v)),
    }
  },
  randomAnswer(data, random) {
    if (data.allowNone && random() < 0.15) return { none: true }
    return {
      values: data.fields.map((f) =>
        f.kind === 'point' ? [randomInt(random), randomInt(random)] : randomInt(random),
      ),
    }
  },
}
