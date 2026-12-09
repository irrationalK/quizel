import type { QuestionModule } from '../types'
import { OrderEditorForm } from './EditorForm'
import { OrderHostView } from './HostView'
import { orderLogic } from './logic'
import { OrderPlayerView } from './PlayerView'
import { OrderRevealView } from './RevealView'
import type { OrderAnswer, OrderPublic, OrderQuestion } from './schema'

export const orderModule: QuestionModule<OrderQuestion, OrderPublic, OrderAnswer> = {
  ...orderLogic,
  PlayerView: OrderPlayerView,
  HostView: OrderHostView,
  EditorForm: OrderEditorForm,
  RevealView: OrderRevealView,
}
