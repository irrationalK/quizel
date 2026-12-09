import type { QuestionLogic } from '../types'
import { slideCheck } from './check'
import { slidePublicPart } from './publicPart'
import {
  slideAnswerSchema,
  slideSchema,
  type SlideAnswer,
  type SlidePublic,
  type SlideQuestion,
} from './schema'

const noAnswer = (): SlideAnswer => {
  throw new Error('Infofolien haben keine Antwort.')
}

export const slideLogic: QuestionLogic<SlideQuestion, SlidePublic, SlideAnswer> = {
  type: 'slide',
  label: 'Infofolie',
  schema: slideSchema,
  answerSchema: slideAnswerSchema,
  publicPart: slidePublicPart,
  check: slideCheck,
  distributionKeys: () => [],
  solution: () => null,
  hasAnswer: false,
  scored: false,
  sampleAnswer: noAnswer,
  randomAnswer: noAnswer,
}
