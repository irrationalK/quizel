import type { QuestionModule } from '../types'
import { CategorizeHostView } from './HostView'
import { categorizeLogic } from './logic'
import { CategorizePlayerView } from './PlayerView'
import { CategorizeRevealView } from './RevealView'
import type { CategorizeAnswer, CategorizePublic, CategorizeQuestion } from './schema'

export const categorizeModule: QuestionModule<
  CategorizeQuestion,
  CategorizePublic,
  CategorizeAnswer
> = {
  ...categorizeLogic,
  PlayerView: CategorizePlayerView,
  HostView: CategorizeHostView,
  RevealView: CategorizeRevealView,
}
