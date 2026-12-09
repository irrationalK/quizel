import { MathText } from '../../math/MathText'
import { OptionBars } from '../shared/OptionBars'
import type { HostViewProps } from '../types'
import styles from './Finderror.module.css'
import type { FinderrorPublic } from './schema'

/** Beamer: Rechnung mit Zeilennummern; im Status 'closed' wie oft jede Zeile getippt wurde. */
export function FinderrorHostView({ data, distribution }: HostViewProps<FinderrorPublic>) {
  if (distribution) {
    return (
      <OptionBars
        options={data.lines.map((text, i) => ({ key: String(i), marker: String(i + 1), text }))}
        counts={distribution.counts}
        total={distribution.total}
      />
    )
  }
  return (
    <ol className={`${styles.lines} ${styles.hostLines}`}>
      {data.lines.map((text, i) => (
        <li key={i} className={styles.line}>
          <span className={styles.number} aria-hidden="true">
            {i + 1}
          </span>
          <MathText text={text} />
        </li>
      ))}
    </ol>
  )
}
