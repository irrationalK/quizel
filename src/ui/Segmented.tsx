import { useId } from 'react'
import styles from './Segmented.module.css'

export type SegmentedOption<T extends string> = { value: T; label: string; disabled?: boolean }

type SegmentedProps<T extends string> = {
  label: string
  hint?: string
  value: T
  options: readonly SegmentedOption<NoInfer<T>>[]
  disabled?: boolean
  /** kleine, zusammenhängende Leiste; Überschrift nur für Screenreader */
  compact?: boolean
  onChange(value: NoInfer<T>): void
}

/** Auswahl aus wenigen Möglichkeiten (Radio-Gruppe als Leiste). */
export function Segmented<T extends string>({
  label,
  hint,
  value,
  options,
  disabled = false,
  compact = false,
  onChange,
}: SegmentedProps<T>) {
  const name = useId()
  return (
    <fieldset
      className={compact ? `${styles.group} ${styles.compact}` : styles.group}
      disabled={disabled}
    >
      <legend className={styles.legend}>{label}</legend>
      <div className={styles.options}>
        {options.map((o) => (
          <label key={o.value} className={styles.option}>
            <input
              type="radio"
              name={name}
              className={styles.input}
              value={o.value}
              checked={value === o.value}
              disabled={o.disabled}
              onChange={() => onChange(o.value)}
            />
            <span className={styles.face}>{o.label}</span>
          </label>
        ))}
      </div>
      {hint && <p className={styles.hint}>{hint}</p>}
    </fieldset>
  )
}
