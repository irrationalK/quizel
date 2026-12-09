import type { QuestionModule } from '../types'
import { SlideEditorForm } from './EditorForm'
import { SlideHostView } from './HostView'
import { slideLogic } from './logic'
import { SlidePlayerView } from './PlayerView'
import { SlideRevealView } from './RevealView'
import type { SlideAnswer, SlidePublic, SlideQuestion } from './schema'

export const slideModule: QuestionModule<SlideQuestion, SlidePublic, SlideAnswer> = {
  ...slideLogic,
  PlayerView: SlidePlayerView,
  HostView: SlideHostView,
  EditorForm: SlideEditorForm,
  RevealView: SlideRevealView,
}
