import type { Distribution } from '../../core/types'
import type { HostViewProps } from '../types'
import { ellipseDistance } from './check'
import { at, keyToPin, pinHint } from './distribution'
import styles from './Pin.module.css'
import { PinBoard } from './PinBoard'
import type { PinPublic, PinTarget } from './schema'

/** Pin-Wolke: jede Rasterzelle als Punkt, Größe nach Anzahl */
export function PinCloud({
  data,
  distribution,
  targets,
}: {
  data: PinPublic
  distribution: Distribution
  /** bei der Auflösung: Punkte in Zielbereichen grün */
  targets?: readonly PinTarget[]
}) {
  const entries = Object.entries(distribution.counts)
  const max = Math.max(1, ...entries.map(([, n]) => n))
  return (
    <>
      {entries.map(([key, n]) => {
        const cell = keyToPin(data.board, key)
        if (!cell || n <= 0) return null
        const size = 14 + 22 * Math.sqrt(n / max)
        const hit = targets?.some((t) => ellipseDistance(t, cell.pin) <= 1)
        const tone = targets ? (hit ? styles.dotHit : styles.dotMiss) : ''
        return (
          <span
            key={key}
            className={[styles.dot, tone].filter(Boolean).join(' ')}
            style={{ ...at(cell.u, cell.v), width: size, height: size }}
            title={`${n}`}
          />
        )
      })}
    </>
  )
}

/** Beamer: Brett; im Status 'closed' die Pin-Wolke ohne Ziele. */
export function PinHostView({ data, distribution }: HostViewProps<PinPublic>) {
  return (
    <div className={styles.wrap}>
      <PinBoard board={data.board} variant="beamer">
        {distribution && (
          <div className={styles.layer}>
            <PinCloud data={data} distribution={distribution} />
          </div>
        )}
      </PinBoard>
      {!distribution && <p className={styles.hint}>{pinHint(data)}</p>}
    </div>
  )
}
