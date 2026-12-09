import type { QuestionModule } from '../types'
import { TruefalseEditorForm } from './EditorForm'
import { TruefalseHostView } from './HostView'
import { truefalseLogic } from './logic'
import { TruefalsePlayerView } from './PlayerView'
import { TruefalseRevealView } from './RevealView'
import type { TruefalseAnswer, TruefalsePublic, TruefalseQuestion } from './schema'

export const truefalseModule: QuestionModule<TruefalseQuestion, TruefalsePublic, TruefalseAnswer> =
  {
    ...truefalseLogic,
    PlayerView: TruefalsePlayerView,
    HostView: TruefalseHostView,
    EditorForm: TruefalseEditorForm,
    RevealView: TruefalseRevealView,
  }
