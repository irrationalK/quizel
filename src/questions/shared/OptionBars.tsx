import { MathText } from '../../math/MathText'
import { answerStyle, toneStyle } from '../../ui'
import styles from './OptionBars.module.css'

export type BarOption = {
  /** Schlüssel in der Verteilung */
  key: string
  /** Position für Buchstabe; ohne Angabe kein Buchstabe (z. B. Zahleneingaben) */
  index?: number
  /** eigene Markierung statt Buchstabe (z. B. Zeilennummer) */
  marker?: string
  text: string
  /** nur bei der Auflösung gesetzt */
  correct?: boolean
  /** Text der Markierung „✓ …“ (Standard: richtig) */
  correctLabel?: string
  /** teilweise richtig (nur bei der Auflösung) */
  partial?: boolean
  /** eigene Wahl (am Gerät) */
  mine?: boolean
}

type Props = {
  options: readonly BarOption[]
  counts: Record<string, number>
  total: number
  /** Auflösung: richtige Optionen markieren */
  reveal?: boolean
  /** nur Lösung und eigene Wahl, ohne Balken und Anzahl (Hausaufgabe) */
  solo?: boolean
}

/** Antwortverteilung als Balken – jede Option mit Farbe, Buchstabe und Anzahl. */
export function OptionBars({ options, counts, total, reveal = false, solo = false }: Props) {
  // Anteil an allen Antworten (nicht am häufigsten Wert): halb gewählt = halber Balken
  const whole = Math.max(1, total, ...options.map((o) => counts[o.key] ?? 0))
  return (
    <ul className={styles.list} data-reveal={reveal || undefined}>
      {options.map((o) => {
        const a =
          o.marker !== undefined
            ? { letter: o.marker, tone: 'yellow' as const }
            : o.index === undefined
              ? null
              : answerStyle(o.index)
        const n = counts[o.key] ?? 0
        // eigene falsche Wahl: pastellrot statt gedimmt, damit sie sofort auffällt
        const mineWrong = reveal && !!o.mine && !o.correct && !o.partial
        // eigene richtige Wahl: pastellgrün
        const mineRight = reveal && !!o.mine && !!o.correct
        const dim = reveal && !o.correct && !o.partial && !mineWrong
        return (
          <li
            key={o.key}
            className={[
              styles.row,
              dim && styles.dim,
              mineWrong && styles.mineWrong,
              mineRight && styles.mineRight,
              !a && styles.noMarker,
              solo && styles.solo,
            ]
              .filter(Boolean)
              .join(' ')}
            style={toneStyle(a?.tone ?? 'yellow')}
          >
            {a && (
              <span className={styles.marker} aria-hidden="true">
                {a.letter}
              </span>
            )}
            <span className={styles.label}>
              <MathText text={o.text} />
              {reveal && o.correct && (
                <span className={styles.correct}>✓ {o.correctLabel ?? 'richtig'}</span>
              )}
              {reveal && !o.correct && o.partial && (
                <span className={styles.partial}>teilweise</span>
              )}
              {o.mine && (
                <span
                  className={[
                    styles.mine,
                    mineWrong && styles.mineTagWrong,
                    mineRight && styles.mineTagRight,
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  {mineWrong ? '✗ deine Wahl' : mineRight ? '✓ deine Wahl' : 'deine Wahl'}
                </span>
              )}
            </span>
            {!solo && (
              <>
                <span className={styles.barTrack}>
                  <span
                    className={[styles.bar, 'grow-x', (n === 0 || n === whole) && styles.flush]
                      .filter(Boolean)
                      .join(' ')}
                    style={{ width: `${(n / whole) * 100}%` }}
                  />
                </span>
                <span className={styles.count}>
                  {n}
                  <span className="visually-hidden"> von {total} Stimmen</span>
                </span>
              </>
            )}
          </li>
        )
      })}
    </ul>
  )
}
