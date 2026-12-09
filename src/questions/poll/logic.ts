import type { QuestionLogic } from '../types'
import { pollCheck } from './check'
import { pollPublicPart } from './publicPart'
import {
  pollAnswerSchema,
  pollSchema,
  type PollAnswer,
  type PollPublic,
  type PollQuestion,
} from './schema'

function pick(data: PollPublic, random: () => number): PollAnswer {
  const ids = data.options.map((o) => o.id)
  const one = () => ids[Math.floor(random() * ids.length)]
  if (!data.multi) return { selected: [one()] }
  const picked = ids.filter(() => random() < 0.4)
  return { selected: picked.length > 0 ? picked : [one()] }
}

export const pollLogic: QuestionLogic<PollQuestion, PollPublic, PollAnswer> = {
  type: 'poll',
  label: 'Umfrage',
  description: 'Stimmungsbild ohne richtige Antwort',
  schema: pollSchema as never,
  answerSchema: pollAnswerSchema,
  publicPart: pollPublicPart,
  check: pollCheck,
  // nur bekannte Optionen zählen
  distributionKeys: (a, data) => {
    const known = new Set(data.options.map((o) => o.id))
    return [...new Set(a.selected)].filter((id) => known.has(id))
  },
  solution: () => null,
  hasAnswer: true,
  scored: false,
  template: (id) => ({
    id,
    type: 'poll',
    prompt: '',
    options: [
      { id: 'a', text: 'Option A' },
      { id: 'b', text: 'Option B' },
    ],
  }),
  sampleAnswer: (q, _correct, random) => pick(pollPublicPart(q), random),
  randomAnswer: pick,
}
