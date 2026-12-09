import type { QuestionModule } from '../types'
import { McEditorForm } from './EditorForm'
import { McHostView } from './HostView'
import { mcLogic } from './logic'
import { McPlayerView } from './PlayerView'
import { McRevealView } from './RevealView'
import type { McAnswer, McPublic, McQuestion } from './schema'

export const mcModule: QuestionModule<McQuestion, McPublic, McAnswer> = {
  ...mcLogic,
  PlayerView: McPlayerView,
  HostView: McHostView,
  EditorForm: McEditorForm,
  RevealView: McRevealView,
}
