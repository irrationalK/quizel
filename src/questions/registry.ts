import type { QuestionType } from '../core/types'
import { mcModule } from './mc'
import { numberModule } from './number'
import { orderModule } from './order'
import { pinModule } from './pin'
import { finderrorModule } from './finderror'
import { pollModule } from './poll'
import { slideModule } from './slide'
import { categorizeModule } from './categorize'
import { matchModule } from './match'
import { sliderModule } from './slider'
import { truefalseModule } from './truefalse'
import type { QuestionModule } from './types'

/**
 * Aufgabentypen mit Oberfläche. Die reine Logik steht in logicRegistry.ts
 * (ohne React, z. B. für Tests und Simulation).
 */
export const QUESTION_MODULES: Partial<Record<QuestionType, QuestionModule>> = {
  mc: mcModule as unknown as QuestionModule,
  truefalse: truefalseModule as unknown as QuestionModule,
  number: numberModule as unknown as QuestionModule,
  pin: pinModule as unknown as QuestionModule,
  finderror: finderrorModule as unknown as QuestionModule,
  poll: pollModule as unknown as QuestionModule,
  slide: slideModule as unknown as QuestionModule,
  categorize: categorizeModule as unknown as QuestionModule,
  match: matchModule as unknown as QuestionModule,
  slider: sliderModule as unknown as QuestionModule,
  order: orderModule as unknown as QuestionModule,
}

export function getModule(type: QuestionType): QuestionModule | null {
  return QUESTION_MODULES[type] ?? null
}
