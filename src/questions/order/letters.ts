import { SEQ } from './check'
import type { OrderPublic } from './schema'

/** Buchstabe eines Elements nach seiner (gemischten) öffentlichen Position: A, B, C … */
export function letterOf(index: number): string {
  return String.fromCharCode(65 + index)
}

/** „B → A → C“ aus einem Verteilungsschlüssel */
export function sequenceLabel(data: OrderPublic, key: string): string {
  const index = new Map(data.items.map((it, i) => [it.id, letterOf(i)]))
  return key
    .slice(SEQ.length)
    .split(',')
    .map((id) => index.get(id) ?? '?')
    .join(' → ')
}
