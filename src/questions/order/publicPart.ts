import { seededShuffle } from '../shared/shuffle'
import type { OrderPublic, OrderQuestion } from './schema'

/**
 * Mischt die Elemente fest (Seed = Frage-ID), damit die gespeicherte richtige
 * Reihenfolge nicht an die Geräte geht. Ergibt das Mischen zufällig die richtige
 * Reihenfolge, wird um eins verschoben.
 */
export function orderPublicPart(q: OrderQuestion): OrderPublic {
  let items = seededShuffle(q.items, `order:${q.id}`)
  if (items.every((it, i) => it.id === q.items[i].id)) items = [...items.slice(1), items[0]]
  return { items: items.map((it) => ({ id: it.id, text: it.text })) }
}
