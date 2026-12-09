import type { RevealViewProps } from '../types'
import { matchPins } from './check'
import { at } from './distribution'
import { PinCloud } from './HostView'
import styles from './Pin.module.css'
import { PinBoard } from './PinBoard'
import { toUnit, type PinAnswer, type PinPublic, type PinTarget } from './schema'

function isTargets(value: unknown): value is PinTarget[] {
  return (
    Array.isArray(value) &&
    value.every((t) => typeof t?.x === 'number' && typeof t?.dx === 'number')
  )
}

/** Zielbereiche als Ellipsen (SVG im Einheitsquadrat, verzerrt wie das Brett) */
function Targets({ data, targets }: { data: PinPublic; targets: readonly PinTarget[] }) {
  return (
    <>
      <svg className={styles.svg} viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
        {targets.map((t, i) => {
          const [u, v] = toUnit(data.board, t.x, t.y)
          const [u2, v2] = toUnit(data.board, t.x + t.dx, t.y + t.dy)
          return (
            <ellipse
              key={i}
              className={styles.target}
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
        const [u, v] = toUnit(data.board, t.x, t.y)
        const [, v2] = toUnit(data.board, t.x, t.y + t.dy)
        return (
          <span key={i} className={styles.targetLabel} style={at(u, v2 - Math.abs(v2 - v) * 0.6)}>
            {t.label}
          </span>
        )
      })}
    </>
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
          <Targets data={data} targets={targets} />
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
