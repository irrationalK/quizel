import type { FinderrorPublic, FinderrorQuestion } from './schema'

/** Entfernt Fehlerzeile und Rückmeldungen. */
export function finderrorPublicPart(q: FinderrorQuestion): FinderrorPublic {
  return { lines: q.lines.map((l) => l.text) }
}
