import type { ReactNode } from 'react'
import type { Media } from '../../core/types'
import { Graph } from '../../math/Graph'
import type { GraphVariant } from '../../math/graphBoard'
import { imageUrl } from '../../math/imageUrl'
import styles from './Pin.module.css'

/** Graph oder Bild mit einer Ebene darüber, die genau das Koordinatenfeld abdeckt. */
export function PinBoard({
  board,
  variant,
  children,
}: {
  board: Media
  variant: GraphVariant
  children?: ReactNode
}) {
  if (board.kind === 'graph') {
    return (
      <Graph
        spec={board}
        variant={variant}
        className={variant === 'beamer' ? styles.boardBeamer : styles.boardDevice}
      >
        {children}
      </Graph>
    )
  }
  return (
    <div
      className={[styles.imageFrame, variant === 'beamer' && styles.imageBeamer]
        .filter(Boolean)
        .join(' ')}
    >
      <img src={imageUrl(board.src)} alt={board.alt} draggable={false} />
      {children}
    </div>
  )
}
