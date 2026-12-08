import { MathText } from '../../math/MathText'
import { answerStyle, ShapeIcon, toneStyle } from '../../ui'
import styles from './OptionBars.module.css'

export type BarOption = {
  /** Schlüssel in der Verteilung */
  key: string
  /** Position für Farbe/Form/Buchstabe */
  index: number
  text: string
  /** nur bei der Auflösung gesetzt */
  correct?: boolean
  /** eigene Wahl (am Gerät) */
  mine?: boolean
}

type Props = {
  options: readonly BarOption[]
  counts: Record<string, number>
  total: number
  /** Auflösung: richtige Optionen markieren */
  reveal?: boolean
}

/** Antwortverteilung als Balken – jede Option mit Farbe, Form, Buchstabe und Anzahl. */
export function OptionBars({ options, counts, total, reveal = false }: Props) {
  const max = Math.max(1, ...options.map((o) => counts[o.key] ?? 0))
  return (
    <ul className={styles.list}>
      {options.map((o) => {
        const a = answerStyle(o.index)
        const n = counts[o.key] ?? 0
        const dim = reveal && !o.correct
        return (
          <li
            key={o.key}
            className={[styles.row, dim && styles.dim].filter(Boolean).join(' ')}
            style={toneStyle(a.tone)}
          >
            <span className={styles.marker} aria-hidden="true">
              <ShapeIcon shape={a.shape} className={styles.icon} />
              {a.letter}
            </span>
            <span className={styles.label}>
              <MathText text={o.text} />
              {reveal && o.correct && <span className={styles.correct}>✓ richtig</span>}
              {o.mine && <span className={styles.mine}>deine Wahl</span>}
            </span>
            <span className={styles.barTrack}>
              <span className={styles.bar} style={{ width: `${(n / max) * 100}%` }} />
            </span>
            <span className={styles.count}>
              {n}
              <span className="visually-hidden"> von {total} Stimmen</span>
            </span>
          </li>
        )
      })}
    </ul>
  )
}
