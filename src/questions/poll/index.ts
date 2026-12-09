import type { QuestionModule } from '../types'
import { PollEditorForm } from './EditorForm'
import { PollHostView } from './HostView'
import { pollLogic } from './logic'
import { PollPlayerView } from './PlayerView'
import { PollRevealView } from './RevealView'
import type { PollAnswer, PollPublic, PollQuestion } from './schema'

export const pollModule: QuestionModule<PollQuestion, PollPublic, PollAnswer> = {
  ...pollLogic,
  PlayerView: PollPlayerView,
  HostView: PollHostView,
  EditorForm: PollEditorForm,
  RevealView: PollRevealView,
}
