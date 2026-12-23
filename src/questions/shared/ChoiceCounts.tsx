import type { CSSProperties, ReactNode } from 'react'
import styles from './ChoiceCounts.module.css'

export type CountChip = {
  key: string
  /** Kurzbezeichnung, z. B. Buchstabe oder Kategoriename (Spaltenkopf) */
  label: ReactNode
  count: number
  correct?: boolean
  mine?: boolean
}

export type CountRow = { key: string; label: ReactNode; chips: CountChip[] }

/**
 * Verteilung je Element (Zuordnen, Kategorien) als Tabelle: Zeilen = Elemente, Spalten = Wahlen
 * (aus der ersten Zeile, alle Zeilen haben dieselben Wahlen in derselben Reihenfolge).
 * Je mehr Stimmen relativ zur stärksten Wahl der Zeile, desto kräftiger und größer die Zelle;
 * Wahlen ohne Stimme sind blass. Mit `reveal` sind richtige Wahlen grün mit ✓.
 */
export function ChoiceCounts({
  rows,
  reveal = false,
  beamer = false,
  solo = false,
}: {
  rows: CountRow[]
  reveal?: boolean
  /** größere Schrift für den Beamer */
  beamer?: boolean
  /** nur Lösung (✓) und eigene Wahl, ohne Anzahl (Hausaufgabe) */
  solo?: boolean
}) {
  const columns = rows[0]?.chips ?? []
  const grid = { '--cols': columns.length } as CSSProperties
  return (
    <div className={`${styles.table} ${beamer ? styles.beamer : ''}`} style={grid}>
      <div className={`${styles.grid} ${styles.head}`} aria-hidden="true">
        <span />
        {columns.map((c) => (
          <span key={c.key} className={styles.colLabel}>
            {c.label}
          </span>
        ))}
      </div>
      <ul className={styles.rows}>
        {rows.map((row) => {
          const max = Math.max(0, ...row.chips.map((c) => c.count))
          const total = row.chips.reduce((sum, c) => sum + c.count, 0)
          return (
            <li key={row.key} className={`${styles.grid} ${styles.row}`}>
              <div className={styles.label}>{row.label}</div>
              {row.chips.map((c) => {
                if (solo) return <SoloCell key={c.key} chip={c} />
                const share = max > 0 ? c.count / max : 0
                const mineWrong = reveal && !!c.mine && !c.correct
                const mineRight = reveal && !!c.mine && !!c.correct
                return (
                  <div key={c.key} className={styles.cell}>
                    <span
                      className={[
                        styles.chip,
                        c.count === 0 && styles.zero,
                        c.count > 0 && c.count === max && styles.top,
                        reveal && c.correct && styles.correct,
                        c.mine && styles.mine,
                        mineWrong && styles.mineWrong,
                        mineRight && styles.mineRight,
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      style={{ '--share': share } as CSSProperties}
                    >
                      <span className={styles.srOnly}>{c.label}: </span>
                      {reveal && c.correct && <span aria-label="richtig">✓</span>}
                      <strong>{c.count}</strong>
                    </span>
                    {c.count > 0 && total > 0 && (
                      <span className={styles.percent}>
                        {Math.round((c.count / total) * 100)} %
                      </span>
                    )}
                    {c.mine && (
                      <span
                        className={[
                          styles.mineTag,
                          mineWrong && styles.mineTagWrong,
                          mineRight && styles.mineTagRight,
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      >
                        {mineWrong ? '✗ deine Wahl' : mineRight ? '✓ deine Wahl' : 'deine Wahl'}
                      </span>
                    )}
                  </div>
                )
              })}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/** Hausaufgabe: ✓ richtig, ✗ eigene falsche Wahl, sonst leer („du“ passt auch in schmale Spalten) */
function SoloCell({ chip: c }: { chip: CountChip }) {
  if (!c.correct && !c.mine) return <div className={styles.cell} />
  return (
    <div className={styles.cell}>
      <span className={`${styles.chip} ${c.correct ? styles.correct : styles.mineWrong}`}>
        <span className={styles.srOnly}>{c.label}: </span>
        <strong aria-label={c.correct ? 'richtig' : 'falsch'}>{c.correct ? '✓' : '✗'}</strong>
      </span>
      {c.mine && (
        <span
          className={`${styles.mineTag} ${c.correct ? styles.mineTagRight : styles.mineTagWrong}`}
        >
          du
        </span>
      )}
    </div>
  )
}
