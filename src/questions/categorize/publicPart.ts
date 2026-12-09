import { contentOrder } from '../shared/content'
import type { CategorizePublic, CategorizeQuestion } from './schema'

/** Entfernt die Kategorie der Elemente; die Reihenfolge folgt dem Inhalt (verrät nichts). */
export function categorizePublicPart(q: CategorizeQuestion): CategorizePublic {
  return {
    categories: q.categories.map((c) => ({ id: c.id, label: c.label })),
    items: contentOrder(q.items.map((i) => i.content)).map((i) => ({
      id: q.items[i].id,
      content: q.items[i].content,
    })),
  }
}
