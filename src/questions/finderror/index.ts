import type { QuestionModule } from '../types'
import { FinderrorEditorForm } from './EditorForm'
import { FinderrorHostView } from './HostView'
import { finderrorLogic } from './logic'
import { FinderrorPlayerView } from './PlayerView'
import { FinderrorRevealView } from './RevealView'
import type { FinderrorAnswer, FinderrorPublic, FinderrorQuestion } from './schema'

export const finderrorModule: QuestionModule<FinderrorQuestion, FinderrorPublic, FinderrorAnswer> =
  {
    ...finderrorLogic,
    PlayerView: FinderrorPlayerView,
    HostView: FinderrorHostView,
    EditorForm: FinderrorEditorForm,
    RevealView: FinderrorRevealView,
  }
