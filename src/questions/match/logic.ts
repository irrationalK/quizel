import type { QuestionLogic } from '../types'
import { matchCheck, matchSolution } from './check'
import { matchPublicPart } from './publicPart'
import {
  matchAnswerSchema,
  matchSchema,
  type MatchAnswer,
  type MatchPublic,
  type MatchQuestion,
} from './schema'

function shuffled(n: number, random: () => number): number[] {
  const a = Array.from({ length: n }, (_, i) => i)
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export const matchLogic: QuestionLogic<MatchQuestion, MatchPublic, MatchAnswer> = {
  type: 'match',
  label: 'Zuordnen',
  description: 'Paare verbinden, z. B. Term und Graph',
  schema: matchSchema,
  answerSchema: matchAnswerSchema as never,
  publicPart: matchPublicPart,
  check: matchCheck,
  distributionKeys: (a, data) =>
    a.pairs
      .filter(([l, r]) => l < data.left.length && r < data.right.length)
      .map(([l, r]) => `${l}-${r}`),
  solution: matchSolution,
  hasAnswer: true,
  scored: true,
  template: (id) => ({
    id,
    type: 'match',
    prompt: '',
    pairs: [
      { left: { text: 'Links 1' }, right: { text: 'Rechts 1' } },
      { left: { text: 'Links 2' }, right: { text: 'Rechts 2' } },
      { left: { text: 'Links 3' }, right: { text: 'Rechts 3' } },
    ],
  }),
  sampleAnswer(q, correct, random) {
    const solution = matchSolution(q)
    const pairs = solution.map((r, l) => [l, r] as [number, number])
    if (!correct) {
      // typischer Fehler: zwei Zuordnungen vertauscht
      const [a, b] = shuffled(pairs.length, random)
      ;[pairs[a][1], pairs[b][1]] = [pairs[b][1], pairs[a][1]]
    }
    return { pairs }
  },
  randomAnswer: (data, random) => ({
    pairs: shuffled(data.right.length, random).map((r, l) => [l, r] as [number, number]),
  }),
}
