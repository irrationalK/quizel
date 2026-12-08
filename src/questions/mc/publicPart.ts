import type { McPublic, McQuestion } from './schema'

/** Entfernt Lösung und Rückmeldungen – nur Text und IDs gehen an die Geräte. */
export function mcPublicPart(q: McQuestion): McPublic {
  return {
    multi: q.multi,
    options: q.options.map((o) => ({ id: o.id, text: o.text })),
  }
}
