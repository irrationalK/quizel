import type { ReactNode } from 'react'
import styles from './ChoiceCounts.module.css'

export type CountChip = {
  key: string
  /** Kurzbezeichnung, z. B. Buchstabe oder Kategoriename */
  label: ReactNode
  count: number
  correct?: boolean
  mine?: boolean
}

export type CountRow = { key: string; label: ReactNode; chips: CountChip[] }

/**
 * Verteilung je Element (Zuordnen, Kategorien): pro Zeile, wie oft welche Wahl getroffen wurde.
 * Mit `reveal` werden richtige Wahlen markiert und falsche gedimmt.
 */
export function ChoiceCounts({ rows, reveal = false }: { rows: CountRow[]; reveal?: boolean }) {
  return (
    <ul className={styles.rows}>
      {rows.map((row) => (
        <li key={row.key} className={styles.row}>
          <div className={styles.label}>{row.label}</div>
          <ul className={styles.chips}>
            {row.chips.map((c) => (
              <li
                key={c.key}
                className={[
                  styles.chip,
                  reveal && c.correct && styles.correct,
                  reveal && !c.correct && styles.dim,
                  c.mine && styles.mine,
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                {reveal && c.correct && <span aria-label="richtig">✓</span>}
                <span className={styles.chipLabel}>{c.label}</span>
                <strong>{c.count}</strong>
                {c.mine && <span className={styles.mineTag}>deine Wahl</span>}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  )
}
