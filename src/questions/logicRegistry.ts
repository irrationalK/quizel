import type { BaseQuestion, QuestionType } from '../core/types'
import { mcLogic } from './mc/logic'
import { numberLogic } from './number/logic'
import { orderLogic } from './order/logic'
import { pinLogic } from './pin/logic'
import { finderrorLogic } from './finderror/logic'
import { pollLogic } from './poll/logic'
import { slideLogic } from './slide/logic'
import { categorizeLogic } from './categorize/logic'
import { matchLogic } from './match/logic'
import { sliderLogic } from './slider/logic'
import { truefalseLogic } from './truefalse/logic'
import type { QuestionLogic } from './types'

/**
 * Reine Logik aller verfügbaren Aufgabentypen (ohne React).
 * Neue Typen: eigener Ordner + Eintrag hier und in registry.ts.
 */
export const QUESTION_LOGIC: Partial<Record<QuestionType, QuestionLogic>> = {
  mc: mcLogic as unknown as QuestionLogic,
  truefalse: truefalseLogic as unknown as QuestionLogic,
  number: numberLogic as unknown as QuestionLogic,
  pin: pinLogic as unknown as QuestionLogic,
  finderror: finderrorLogic as unknown as QuestionLogic,
  poll: pollLogic as unknown as QuestionLogic,
  slide: slideLogic as unknown as QuestionLogic,
  categorize: categorizeLogic as unknown as QuestionLogic,
  match: matchLogic as unknown as QuestionLogic,
  slider: sliderLogic as unknown as QuestionLogic,
  order: orderLogic as unknown as QuestionLogic,
}

export function getLogic(type: QuestionType): QuestionLogic {
  const logic = QUESTION_LOGIC[type]
  if (!logic) throw new Error(`Unbekannter Aufgabentyp: ${type}`)
  return logic
}

export function getLogicFor(q: BaseQuestion): QuestionLogic {
  return getLogic(q.type)
}
