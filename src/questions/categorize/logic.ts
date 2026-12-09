import type { QuestionLogic } from '../types'
import { categorizeCheck } from './check'
import { categorizePublicPart } from './publicPart'
import {
  categorizeAnswerSchema,
  categorizeSchema,
  type CategorizeAnswer,
  type CategorizePublic,
  type CategorizeQuestion,
} from './schema'

export const categorizeLogic: QuestionLogic<
  CategorizeQuestion,
  CategorizePublic,
  CategorizeAnswer
> = {
  type: 'categorize',
  label: 'Kategorien',
  description: 'Elemente in Kategorien einsortieren',
  schema: categorizeSchema as never,
  answerSchema: categorizeAnswerSchema,
  publicPart: categorizePublicPart,
  check: categorizeCheck,
  distributionKeys(a, data) {
    const cats = new Set(data.categories.map((c) => c.id))
    return data.items
      .filter((i) => cats.has(a.assignment[i.id]))
      .map((i) => `${i.id}:${a.assignment[i.id]}`)
  },
  solution: (q) => Object.fromEntries(q.items.map((i) => [i.id, i.category])),
  hasAnswer: true,
  scored: true,
  template: (id) => ({
    id,
    type: 'categorize',
    prompt: '',
    categories: [
      { id: 'k1', label: 'Kategorie 1' },
      { id: 'k2', label: 'Kategorie 2' },
    ],
    items: [
      { id: 'e1', content: { text: 'Element 1' }, category: 'k1' },
      { id: 'e2', content: { text: 'Element 2' }, category: 'k2' },
      { id: 'e3', content: { text: 'Element 3' }, category: 'k1' },
    ],
  }),
  sampleAnswer(q, correct, random) {
    const assignment = Object.fromEntries(q.items.map((i) => [i.id, i.category]))
    if (!correct) {
      // ein bis zwei Elemente falsch einsortiert
      const wrong = 1 + Math.floor(random() * Math.min(2, q.items.length))
      for (let n = 0; n < wrong; n++) {
        const item = q.items[Math.floor(random() * q.items.length)]
        const others = q.categories.filter((c) => c.id !== item.category)
        assignment[item.id] = others[Math.floor(random() * others.length)].id
      }
    }
    return { assignment }
  },
  randomAnswer: (data, random) => ({
    assignment: Object.fromEntries(
      data.items.map((i) => [
        i.id,
        data.categories[Math.floor(random() * data.categories.length)].id,
      ]),
    ),
  }),
}
