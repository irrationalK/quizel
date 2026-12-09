import type { RevealViewProps } from '../types'
import { matchPins } from './check'
import { at } from './distribution'
import { PinCloud } from './HostView'
import styles from './Pin.module.css'
import { PinBoard } from './PinBoard'
import { PinTargets } from './PinTargets'
import { toUnit, type PinAnswer, type PinPublic, type PinTarget } from './schema'

function isTargets(value: unknown): value is PinTarget[] {
  return (
    Array.isArray(value) &&
    value.every((t) => typeof t?.x === 'number' && typeof t?.dx === 'number')
  )
}

export function PinRevealView({
  data,
  reveal,
  myAnswer,
  compact,
}: RevealViewProps<PinPublic, PinAnswer>) {
  const targets = isTargets(reveal.solution) ? reveal.solution : []
  const mine = myAnswer?.pins.slice(0, data.maxPins) ?? []
  const match = matchPins(targets, mine)
  return (
    <div className={styles.wrap}>
      <PinBoard board={data.board} variant={compact ? 'device' : 'beamer'}>
        <div className={styles.layer}>
          <PinTargets board={data.board} targets={targets} />
          {!compact && (
            <PinCloud data={data} distribution={reveal.distribution} targets={targets} />
          )}
          {compact &&
            mine.map((p, i) => {
              const [u, v] = toUnit(data.board, p.x, p.y)
              const hit = match[i] !== null
              return (
                <span
                  key={i}
                  className={[styles.pin, hit ? styles.hit : styles.miss].join(' ')}
                  style={at(u, v)}
                  aria-label={hit ? 'Treffer' : 'daneben'}
                >
                  {hit ? '✓' : '✗'}
                </span>
              )
            })}
        </div>
      </PinBoard>
      <p className={styles.legend}>
        <span className={styles.legendItem}>
          <span className={styles.swatch} style={{ background: 'var(--green-soft)' }} />
          Zielbereich
        </span>
        {compact ? (
          <span>
            {match.filter((m) => m !== null).length} von {targets.length} Zielen getroffen
          </span>
        ) : (
          <>
            <span className={styles.legendItem}>
              <span className={styles.swatch} style={{ background: 'var(--correct)' }} />✓ im Ziel
            </span>
            <span className={styles.legendItem}>
              <span className={styles.swatch} style={{ background: 'var(--sand)' }} />
              daneben
            </span>
          </>
        )}
      </p>
    </div>
  )
}
