import type { QuestionLogic } from '../types'
import { sliderCheck } from './check'
import { sliderPublicPart } from './publicPart'
import {
  sliderAnswerSchema,
  sliderSchema,
  type SliderAnswer,
  type SliderPublic,
  type SliderQuestion,
  type SliderSolution,
} from './schema'
import { countLabels } from '../shared/teamHint'
import { formatValue, snap } from './values'

export const sliderLogic: QuestionLogic<SliderQuestion, SliderPublic, SliderAnswer> = {
  type: 'slider',
  label: 'Schieberegler',
  description: 'Einen Wert mit dem Regler einstellen',
  schema: sliderSchema as never,
  answerSchema: sliderAnswerSchema,
  publicPart: sliderPublicPart,
  check: sliderCheck,
  distributionKeys: (a, d) => [String(snap(a.value, d.min, d.max, d.step))],
  teamHint: (answers, d) => ({
    values: countLabels(
      answers.map((a) => formatValue(snap(a.value, d.min, d.max, d.step), d.step)),
    ),
  }),
  solution: (q): SliderSolution => ({ value: q.solution, tolerance: q.tolerance }),
  hasAnswer: true,
  scored: true,
  template: (id) => ({
    id,
    type: 'slider',
    prompt: '',
    min: 0,
    max: 10,
    step: 1,
    solution: 5,
    tolerance: 0,
  }),
  sampleAnswer(q, correct, random) {
    if (correct) {
      const v = q.solution + (random() * 2 - 1) * q.tolerance
      const snapped = snap(v, q.min, q.max, q.step)
      return { value: Math.abs(snapped - q.solution) <= q.tolerance + 1e-9 ? snapped : q.solution }
    }
    // daneben: mindestens doppelte Toleranz (und mindestens drei Schritte) entfernt
    const gap = Math.max(2 * q.tolerance + q.step, 3 * q.step)
    const below = q.solution - gap >= q.min
    const above = q.solution + gap <= q.max
    const dir = above && (!below || random() < 0.5) ? 1 : -1
    const far = dir > 0 ? q.max : q.min
    const v = q.solution + dir * (gap + random() * Math.max(0, Math.abs(far - q.solution) - gap))
    return { value: snap(v, q.min, q.max, q.step) }
  },
  randomAnswer: (d, random) => ({
    value: snap(d.min + random() * (d.max - d.min), d.min, d.max, d.step),
  }),
}
