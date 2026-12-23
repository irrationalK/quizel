import { useId, useRef, type ReactNode } from 'react'
import styles from './Segmented.module.css'
import { SlidingMarker } from './SlidingMarker'

export type SegmentedOption<T extends string> = { value: T; label: ReactNode; disabled?: boolean }

type SegmentedProps<T extends string> = {
  label: string
  hint?: string
  value: T
  options: readonly SegmentedOption<NoInfer<T>>[]
  disabled?: boolean
  /** Überschrift nur für Screenreader, etwas niedriger (z. B. Vorschau-Schalter) */
  compact?: boolean
  /** Überschrift nur für Screenreader (Reiter) */
  hideLabel?: boolean
  onChange(value: NoInfer<T>): void
}

/**
 * Auswahl aus wenigen Möglichkeiten (Radio-Gruppe als Leiste). Überall gleich: die Auswahl ist
 * pastellgelb wie in der Navigation, die Markierung gleitet zur neuen Auswahl.
 */
export function Segmented<T extends string>({
  label,
  hint,
  value,
  options,
  disabled = false,
  compact = false,
  hideLabel = compact,
  onChange,
}: SegmentedProps<T>) {
  const name = useId()
  const bar = useRef<HTMLDivElement>(null)
  return (
    <fieldset
      className={[styles.group, compact && styles.compact, hideLabel && styles.noLabel]
        .filter(Boolean)
        .join(' ')}
      disabled={disabled}
    >
      <legend className={styles.legend}>{label}</legend>
      <div ref={bar} className={styles.options}>
        <SlidingMarker container={bar} active={options.findIndex((o) => o.value === value)} />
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
