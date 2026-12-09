import type { Media } from '../../core/types'
import { at } from './distribution'
import styles from './Pin.module.css'
import { toUnit, type PinTarget } from './schema'

/** Zielbereiche als Ellipsen (SVG im Einheitsquadrat, verzerrt wie das Brett) */
export function PinTargets({
  board,
  targets,
  selected,
}: {
  board: Media
  targets: readonly PinTarget[]
  /** im Editor hervorgehobenes Ziel */
  selected?: number
}) {
  return (
    <>
      <svg className={styles.svg} viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
        {targets.map((t, i) => {
          const [u, v] = toUnit(board, t.x, t.y)
          const [u2, v2] = toUnit(board, t.x + t.dx, t.y + t.dy)
          return (
            <ellipse
              key={i}
              className={[styles.target, selected === i && styles.targetSelected]
                .filter(Boolean)
                .join(' ')}
              cx={u}
              cy={v}
              rx={Math.abs(u2 - u)}
              ry={Math.abs(v2 - v)}
              vectorEffect="non-scaling-stroke"
            />
          )
        })}
      </svg>
      {targets.map((t, i) => {
        if (!t.label) return null
        const [u, v] = toUnit(board, t.x, t.y)
        const [, v2] = toUnit(board, t.x, t.y + t.dy)
        return (
          <span key={i} className={styles.targetLabel} style={at(u, v2 - Math.abs(v2 - v) * 0.6)}>
            {t.label}
          </span>
        )
      })}
    </>
  )
}
