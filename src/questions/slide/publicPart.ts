import type { SlidePublic, SlideQuestion } from './schema'

export function slidePublicPart(q: SlideQuestion): SlidePublic {
  return q.title ? { title: q.title } : {}
}
