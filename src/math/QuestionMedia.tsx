import type { Media } from '../core/types'
import { Graph } from './Graph'
import type { GraphVariant } from './graphBoard'
import { imageUrl } from './imageUrl'

/** Graph oder Bild zur Aufgabe (CLAUDE.md 7.1 `media`). */
export function QuestionMedia({
  media,
  variant,
  className,
}: {
  media: Media | undefined
  variant: GraphVariant
  className?: string
}) {
  if (!media) return null
  if (media.kind === 'graph') return <Graph spec={media} variant={variant} className={className} />
  return <img className={className} src={imageUrl(media.src)} alt={media.alt} />
}
