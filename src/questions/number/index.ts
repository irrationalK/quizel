import type { QuestionModule } from '../types'
import { NumberEditorForm } from './EditorForm'
import { NumberHostView } from './HostView'
import { numberLogic } from './logic'
import { NumberPlayerView } from './PlayerView'
import { NumberRevealView } from './RevealView'
import type { NumberAnswer, NumberPublic, NumberQuestion } from './schema'

export const numberModule: QuestionModule<NumberQuestion, NumberPublic, NumberAnswer> = {
  ...numberLogic,
  PlayerView: NumberPlayerView,
  HostView: NumberHostView,
  EditorForm: NumberEditorForm,
  RevealView: NumberRevealView,
}
