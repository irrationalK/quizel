import type { QuestionModule } from '../types'
import { MatchEditorForm } from './EditorForm'
import { MatchHostView } from './HostView'
import { matchLogic } from './logic'
import { MatchPlayerView } from './PlayerView'
import { MatchRevealView } from './RevealView'
import type { MatchAnswer, MatchPublic, MatchQuestion } from './schema'

export const matchModule: QuestionModule<MatchQuestion, MatchPublic, MatchAnswer> = {
  ...matchLogic,
  PlayerView: MatchPlayerView,
  HostView: MatchHostView,
  EditorForm: MatchEditorForm,
  RevealView: MatchRevealView,
}
