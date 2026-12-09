import { contentOrder } from '../shared/content'
import type { MatchPublic, MatchQuestion } from './schema'

/** Öffentliche Reihenfolge rechts → ursprünglicher Paar-Index */
export function rightOrder(q: MatchQuestion): number[] {
  return contentOrder(q.pairs.map((p) => p.right))
}

export function matchPublicPart(q: MatchQuestion): MatchPublic {
  return {
    left: q.pairs.map((p) => p.left),
    right: rightOrder(q).map((i) => q.pairs[i].right),
  }
}
