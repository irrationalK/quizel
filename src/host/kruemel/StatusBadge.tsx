import { STATUS_LABEL, type AssignmentStatus } from '../../core/kruemel'
import styles from './Kruemel.module.css'

/** Status mit Farbe UND Symbol/Text (KRUEMEL.md 11) */
export function StatusBadge({ status }: { status: AssignmentStatus }) {
  const label = STATUS_LABEL[status]
  return (
    <span className={`${styles.status} ${styles[status]}`}>
      <span aria-hidden="true">{label.symbol}</span> {label.text}
    </span>
  )
}
