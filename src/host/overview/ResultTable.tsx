import type { ReactNode } from 'react'
import { Card } from '../../ui'
import styles from './Overview.module.css'

/** Tabelle Personen × Fragen in einer Karte (Auswertung und Hausaufgabe), darunter die Legende */
export function ResultTable({
  label,
  head,
  children,
  legend,
}: {
  label: string
  /** Spaltenköpfe (<th>) */
  head: ReactNode
  /** Zeilen (<tr>) */
  children: ReactNode
  legend: ReactNode
}) {
  return (
    <Card className={styles.tableCard}>
      <div className={styles.tableWrap}>
        <table className={styles.table} aria-label={label}>
          <thead>
            <tr>{head}</tr>
          </thead>
          <tbody>{children}</tbody>
        </table>
      </div>
      <p className={styles.small}>{legend}</p>
    </Card>
  )
}

/** Spaltenkopf einer Frage: nur die Nummer, der Rest als Hinweis */
export function QuestionHead({ index, title }: { index: number; title: string }) {
  return (
    <th scope="col" className={styles.mid} title={`Frage ${index + 1}: ${title}`}>
      {index + 1}
    </th>
  )
}

export type MarkTone = 'correct' | 'partial' | 'wrong' | 'open' | 'neutral' | 'none'

const SYMBOL: Record<MarkTone, string> = {
  correct: '✓',
  partial: '½',
  wrong: '✗',
  open: '…',
  neutral: '✓',
  none: '–',
}

/** Ergebnis einer Person bei einer Frage: farbiges Kästchen mit Symbol, dahinter ggf. ein Zusatz */
export function MarkCell({
  tone,
  label,
  extra,
}: {
  tone: MarkTone
  /** vollständiger Text (Bildschirmleser, Hinweis beim Zeigen) */
  label: string
  extra?: ReactNode
}) {
  return (
    <td className={styles.mid} title={label} aria-label={label} data-result={tone}>
      <span className={`${styles.mark} ${styles[tone]}`}>{SYMBOL[tone]}</span>
      {extra && <span className={styles.extra}>{extra}</span>}
    </td>
  )
}
