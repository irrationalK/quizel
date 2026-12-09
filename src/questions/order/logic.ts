import type { QuestionLogic } from '../types'
import { isPermutation, orderCheck, orderKeys } from './check'
import { orderPublicPart } from './publicPart'
import {
  orderAnswerSchema,
  orderSchema,
  type OrderAnswer,
  type OrderPublic,
  type OrderQuestion,
} from './schema'

function shuffled(ids: readonly string[], random: () => number): string[] {
  const a = [...ids]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export const orderLogic: QuestionLogic<OrderQuestion, OrderPublic, OrderAnswer> = {
  type: 'order',
  label: 'Reihenfolge',
  description: 'Schritte in die richtige Reihenfolge bringen',
  schema: orderSchema as never,
  answerSchema: orderAnswerSchema,
  publicPart: orderPublicPart,
  check: orderCheck,
  distributionKeys: (a, data) =>
    isPermutation(
      data.items.map((it) => it.id),
      a.order,
    )
      ? orderKeys(a)
      : [],
  solution: (q) => q.items.map((it) => it.id),
  hasAnswer: true,
  scored: true,
  template: (id) => ({
    id,
    type: 'order',
    prompt: '',
    items: [
      { id: 's1', text: 'Schritt 1' },
      { id: 's2', text: 'Schritt 2' },
      { id: 's3', text: 'Schritt 3' },
    ],
  }),
  sampleAnswer(q, correct, random) {
    const ids = q.items.map((it) => it.id)
    if (correct) return { order: ids }
    // typischer Fehler: zwei benachbarte Schritte vertauscht
    const i = Math.floor(random() * (ids.length - 1))
    const order = [...ids]
    ;[order[i], order[i + 1]] = [order[i + 1], order[i]]
    return { order }
  },
  randomAnswer(data, random) {
    return {
      order: shuffled(
        data.items.map((it) => it.id),
        random,
      ),
    }
  },
}
