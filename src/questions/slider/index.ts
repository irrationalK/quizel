import type { QuestionModule } from '../types'
import { SliderHostView } from './HostView'
import { sliderLogic } from './logic'
import { SliderPlayerView } from './PlayerView'
import { SliderRevealView } from './RevealView'
import type { SliderAnswer, SliderPublic, SliderQuestion } from './schema'

export const sliderModule: QuestionModule<SliderQuestion, SliderPublic, SliderAnswer> = {
  ...sliderLogic,
  PlayerView: SliderPlayerView,
  HostView: SliderHostView,
  RevealView: SliderRevealView,
}
