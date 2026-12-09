import type { PollPublic, PollQuestion } from './schema'

export function pollPublicPart(q: PollQuestion): PollPublic {
  return { multi: q.multi ?? false, options: q.options.map((o) => ({ id: o.id, text: o.text })) }
}
