import type { Distribution } from '../../core/types'
import styles from './Slider.module.css'
import { buildBins, type Bin } from './bins'
import { formatValue } from './values'

export function Histogram({
  distribution,
  min,
  max,
  step,
  solution,
  compact = false,
}: {
  distribution: Distribution
  min: number
  max: number
  step: number
  /** bei der Auflösung: Klassen im Toleranzbereich grün */
  solution?: { value: number; tolerance: number }
  compact?: boolean
}) {
  const bins = buildBins(distribution, min, max, step)
  const top = Math.max(1, ...bins.map((b) => b.count))
  const hit = (b: Bin) =>
    solution !== undefined &&
    b.to >= solution.value - solution.tolerance - 1e-9 &&
    b.from <= solution.value + solution.tolerance + 1e-9
  return (
    <figure
      className={`${styles.histogram} ${compact ? styles.compact : ''}`}
      style={{ margin: 0 }}
      data-reveal={solution ? true : undefined}
    >
      <div className={styles.bars} role="img" aria-label="Verteilung der eingestellten Werte">
        {bins.map((b, i) => (
          <div
            key={i}
            className={`${styles.bar} ${solution ? (hit(b) ? styles.hit : styles.miss) : ''}`}
            title={`${formatValue(b.from, step)}: ${b.count}`}
          >
            {b.count > 0 && <span className={styles.count}>{b.count}</span>}
            <span
              className={`${styles.fill} grow-y`}
              style={{ height: `${(b.count / top) * 85}%` }}
            />
          </div>
        ))}
      </div>
      <figcaption className={styles.axis}>
        <span>{formatValue(min, step)}</span>
        <span>{formatValue(max, step)}</span>
      </figcaption>
    </figure>
  )
}
