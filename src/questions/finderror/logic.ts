import { countLabels } from '../shared/teamHint'
import type { QuestionLogic } from '../types'
import { finderrorCheck } from './check'
import { finderrorPublicPart } from './publicPart'
import {
  finderrorAnswerSchema,
  finderrorSchema,
  type FinderrorAnswer,
  type FinderrorPublic,
  type FinderrorQuestion,
} from './schema'

export const finderrorLogic: QuestionLogic<FinderrorQuestion, FinderrorPublic, FinderrorAnswer> = {
  type: 'finderror',
  label: 'Fehler finden',
  description: 'Die fehlerhafte Zeile einer Rechnung finden',
  schema: finderrorSchema as never,
  answerSchema: finderrorAnswerSchema,
  publicPart: finderrorPublicPart,
  check: finderrorCheck,
  distributionKeys: (a, data) => (a.line < data.lines.length ? [String(a.line)] : []),
  teamHint: (answers, data) => ({
    values: countLabels(
      answers.filter((a) => a.line < data.lines.length).map((a) => `Zeile ${a.line + 1}`),
    ),
  }),
  solution: (q) => q.errorLine,
  hasAnswer: true,
  scored: true,
  template: (id) => ({
    id,
    type: 'finderror',
    prompt: '',
    lines: [{ text: 'Zeile 1' }, { text: 'Zeile 2' }, { text: 'Zeile 3' }],
    errorLine: 1,
  }),
  sampleAnswer(q, correct, random) {
    if (correct) return { line: q.errorLine }
    // Fehlantworten bevorzugt auf Zeilen mit Rückmeldung (typische Fehlvorstellung)
    const wrong = q.lines.map((l, i) => ({ l, i })).filter((x) => x.i !== q.errorLine)
    const preferred = wrong.filter((x) => x.l.feedback)
    const pool = preferred.length > 0 && random() < 0.7 ? preferred : wrong
    return { line: pool[Math.floor(random() * pool.length)].i }
  },
  randomAnswer: (data, random) => ({ line: Math.floor(random() * data.lines.length) }),
}
