import { countKeys } from '../shared/teamHint'
import type { QuestionLogic } from '../types'
import { truefalseCheck } from './check'
import { truefalsePublicPart } from './publicPart'
import {
  truefalseAnswerSchema,
  truefalseSchema,
  type TruefalseAnswer,
  type TruefalsePublic,
  type TruefalseQuestion,
} from './schema'

export const truefalseLogic: QuestionLogic<TruefalseQuestion, TruefalsePublic, TruefalseAnswer> = {
  type: 'truefalse',
  label: 'Richtig oder falsch',
  description: 'Eine Aussage als richtig oder falsch beurteilen',
  schema: truefalseSchema,
  answerSchema: truefalseAnswerSchema,
  publicPart: truefalsePublicPart,
  check: truefalseCheck,
  distributionKeys: (a) => [String(a.value)],
  teamHint: (answers) => ({ counts: countKeys(answers.map((a) => String(a.value))) }),
  solution: (q) => q.correct,
  hasAnswer: true,
  scored: true,
  template: (id) => ({ id, type: 'truefalse', prompt: '', correct: true }),
  sampleAnswer: (q, correct) => ({ value: correct ? q.correct : !q.correct }),
  randomAnswer: (_data, random) => ({ value: random() < 0.5 }),
}
