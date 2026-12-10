import { countKeys } from '../shared/teamHint'
import type { QuestionLogic } from '../types'
import { mcCheck } from './check'
import { mcPublicPart } from './publicPart'
import { mcAnswerSchema, mcSchema, type McAnswer, type McPublic, type McQuestion } from './schema'

export const mcLogic: QuestionLogic<McQuestion, McPublic, McAnswer> = {
  type: 'mc',
  label: 'Multiple Choice',
  description: 'Eine oder mehrere richtige Antworten auswählen',
  schema: mcSchema as never,
  answerSchema: mcAnswerSchema,
  publicPart: mcPublicPart,
  check: mcCheck,
  distributionKeys: (a) => [...new Set(a.selected)],
  teamHint: (answers) => ({ counts: countKeys(answers.flatMap((a) => [...new Set(a.selected)])) }),
  solution: (q) => q.options.filter((o) => o.correct).map((o) => o.id),
  hasAnswer: true,
  scored: true,
  template: (id) => ({
    id,
    type: 'mc',
    prompt: '',
    multi: false,
    options: [
      { id: 'a', text: 'Antwort A', correct: true },
      { id: 'b', text: 'Antwort B', correct: false },
    ],
  }),
  sampleAnswer(q, correct, random) {
    const right = q.options.filter((o) => o.correct).map((o) => o.id)
    // Fehlantworten bevorzugt mit Distraktoren, die eine Rückmeldung tragen
    const wrong = q.options.filter((o) => !o.correct)
    const preferred = wrong.filter((o) => o.feedback)
    const pool = preferred.length > 0 && random() < 0.7 ? preferred : wrong
    if (correct) return { selected: right }
    const pick = pool[Math.floor(random() * pool.length)] ?? wrong[0]
    return { selected: pick ? [pick.id] : [] }
  },
  randomAnswer(data, random) {
    const ids = data.options.map((o) => o.id)
    if (!data.multi) return { selected: [ids[Math.floor(random() * ids.length)]] }
    // Mehrfachwahl: jede Option mit 50 %, mindestens eine
    const picked = ids.filter(() => random() < 0.5)
    return { selected: picked.length > 0 ? picked : [ids[Math.floor(random() * ids.length)]] }
  },
}
