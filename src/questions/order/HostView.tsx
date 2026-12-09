import { MathText } from '../../math/MathText'
import { OptionBars } from '../shared/OptionBars'
import type { HostViewProps } from '../types'
import { SEQ } from './check'
import { letterOf, sequenceLabel } from './letters'
import styles from './Order.module.css'
import type { OrderPublic } from './schema'

/** Höchstens so viele verschiedene Reihenfolgen als Balken */
const MAX_BARS = 5

/** Beamer: Elemente mit Buchstaben; im Status 'closed' die häufigsten Reihenfolgen ohne Lösung. */
export function OrderHostView({ data, distribution }: HostViewProps<OrderPublic>) {
  if (distribution) {
    const seqs = Object.entries(distribution.counts)
      .filter(([k, n]) => k.startsWith(SEQ) && n > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_BARS)
    return (
      <div className={styles.wrap}>
        <ul className={[styles.list, styles.hostList].join(' ')}>
          {data.items.map((it, i) => (
            <li key={it.id} className={styles.hostItem}>
              <span className={styles.letter}>{letterOf(i)}</span>
              <MathText text={it.text} />
            </li>
          ))}
        </ul>
        <OptionBars
          options={seqs.map(([key]) => ({ key, text: sequenceLabel(data, key) }))}
          counts={distribution.counts}
          total={distribution.total}
        />
      </div>
    )
  }
  return (
    <ul className={[styles.list, styles.hostList].join(' ')}>
      {data.items.map((it, i) => (
        <li key={it.id} className={styles.hostItem}>
          <span className={styles.letter}>{letterOf(i)}</span>
          <MathText text={it.text} />
        </li>
      ))}
    </ul>
  )
}
