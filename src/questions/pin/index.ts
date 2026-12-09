import type { QuestionModule } from '../types'
import { PinHostView } from './HostView'
import { pinLogic } from './logic'
import { PinPlayerView } from './PlayerView'
import { PinRevealView } from './RevealView'
import type { PinAnswer, PinPublic, PinQuestion } from './schema'

export const pinModule: QuestionModule<PinQuestion, PinPublic, PinAnswer> = {
  ...pinLogic,
  PlayerView: PinPlayerView,
  HostView: PinHostView,
  RevealView: PinRevealView,
}
