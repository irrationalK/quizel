import { useId, type InputHTMLAttributes } from 'react'
import styles from './Input.module.css'

type InputProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string
  hint?: string
  error?: string
  /** Monospace, groß und zentriert – für PIN und Codes */
  mono?: boolean
  /** Bezeichnung nur für Screenreader (z. B. in einer Tabelle mit Spaltenkopf) */
  hideLabel?: boolean
}

export function Input({
  label,
  hint,
  error,
  mono = false,
  hideLabel = false,
  id,
  className,
  ...rest
}: InputProps) {
  const autoId = useId()
  const inputId = id ?? autoId
  const hintId = `${inputId}-hint`
  const errorId = `${inputId}-error`
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined
  const classes = [styles.input, mono && styles.mono, error && styles.invalid, className]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={styles.field}>
      <label className={hideLabel ? 'visually-hidden' : styles.label} htmlFor={inputId}>
        {label}
      </label>
      <input
        id={inputId}
        className={classes}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...rest}
      />
      {hint && (
        <span id={hintId} className={styles.hint}>
          {hint}
        </span>
      )}
      {error && (
        <span id={errorId} className={styles.error} role="alert">
          ✗ {error}
        </span>
      )}
    </div>
  )
}
