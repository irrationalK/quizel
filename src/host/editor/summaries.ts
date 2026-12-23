/** Kurztexte im Editor: Zeile der Fragenliste, Stand der zugeklappten Bereiche. */
import type { Question } from '../../core/quizSchema'
import { DEFAULT_POINTS } from '../../core/scoring'
import type { Media } from '../../core/types'
import { termToTex } from '../../math/terms'

const number = new Intl.NumberFormat('de-DE')

/** Aufgabentext in einer Zeile; Formeln bleiben erhalten, abgesetzte stehen im Text */
export function snippet(q: Question): string {
  const text = (q.type === 'slide' && typeof q.title === 'string' && q.title) || q.prompt
  return text.replaceAll('$$', '$').replace(/\s+/g, ' ').trim() || '(ohne Text)'
}

/** „Graph oder Bild“: z. B. Graph mit Term (als Formel) oder Bildbeschreibung */
export function mediaSummary(media: Media | undefined): string {
  if (!media) return 'ohne'
  if (media.kind === 'image') {
    if (!media.src) return 'Bild fehlt noch'
    return media.alt ? `Bild: ${media.alt}` : 'Bild'
  }
  const terms = media.functions.map((f) => {
    const tex = termToTex(f.term)
    return tex === null ? f.term : `$${tex}$`
  })
  if (terms.length === 0) return 'Graph'
  return `Graph: ${terms.slice(0, 2).join(', ')}${terms.length > 2 ? ' …' : ''}`
}

/** „Weitere Angaben“, z. B. „60 s · 1.000 Punkte · Nullstellen · mit Erklärung“ */
export function detailsSummary(
  q: Question,
  type: { hasAnswer: boolean; scored: boolean },
  defaultTimeLimit: number,
): string {
  const time = q.timeLimit === null ? 'ohne Zeitlimit' : `${q.timeLimit ?? defaultTimeLimit} s`
  return [
    type.hasAnswer && time,
    type.scored && `${number.format(q.points ?? DEFAULT_POINTS)} Punkte`,
    type.scored && q.tags?.join(', '),
    type.hasAnswer && q.explanation && 'mit Erklärung',
  ]
    .filter(Boolean)
    .join(' · ')
}
