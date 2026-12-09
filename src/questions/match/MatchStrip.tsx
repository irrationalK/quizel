import type { Content } from '../../core/types'
import { ContentView } from '../shared/ContentView'
import { rightLetter } from './letters'
import styles from './MatchStrip.module.css'

/** Beamer: Elemente einer Seite nebeneinander, jeweils mit Kennung (1, 2 … bzw. A, B …). */
export function MatchStrip({
  items,
  markerFor,
  label,
}: {
  items: Content[]
  markerFor(i: number): string
  label: string
}) {
  return (
    <ul className={styles.strip} aria-label={label}>
      {items.map((c, i) => (
        <li key={i} className={styles.card}>
          <span className={styles.marker}>{markerFor(i)}</span>
          <ContentView content={c} variant="beamer" />
        </li>
      ))}
    </ul>
  )
}

/** Beamer-Übersicht: oben die linke Seite (1, 2 …), darunter die rechte (A, B …). */
export function MatchOverview({ left, right }: { left: Content[]; right: Content[] }) {
  return (
    <div className={styles.overview}>
      <MatchStrip items={left} markerFor={(i) => String(i + 1)} label="Links" />
      <MatchStrip items={right} markerFor={rightLetter} label="Rechts" />
    </div>
  )
}
