/** Gemeinsame Eingabefelder für die Editor-Formulare der Aufgabentypen. */
import { useState, type ReactNode } from 'react'
import { formatNumber, parseNumber } from '../../../core/parseNumber'
import { Input } from '../../../ui'
import styles from './Editor.module.css'
import { splitTags } from './list'

/**
 * Text eines Zahlenfelds. Ändert sich der Wert von außen (anderer Stand), wird der Text
 * neu gesetzt – sonst bleibt die Eingabe stehen (z. B. „0,“ während des Tippens).
 */
function useNumberText(value: number | undefined) {
  const [state, setState] = useState({ text: format(value), value })
  if (state.value !== value) {
    const typed = state.text.trim() === '' ? undefined : parseNumber(state.text)
    const text = typed === value ? state.text : format(value)
    setState({ text, value })
    return [text, (t: string, v: number | undefined) => setState({ text: t, value: v })] as const
  }
  return [
    state.text,
    (t: string, v: number | undefined) => setState({ text: t, value: v }),
  ] as const
}

function format(value: number | undefined) {
  return value === undefined ? '' : formatNumber(value)
}

type NumberProps = {
  label: string
  hint?: string
  placeholder?: string
  min?: number
  max?: number
  integer?: boolean
  className?: string
}

function rangeError(n: number, { min, max, integer }: NumberProps): string | undefined {
  if (integer && !Number.isInteger(n)) return 'Bitte eine ganze Zahl.'
  if (min !== undefined && n < min) return `Mindestens ${formatNumber(min)}.`
  if (max !== undefined && n > max) return `Höchstens ${formatNumber(max)}.`
  return undefined
}

/** Zahl, die leer bleiben darf (dann gilt der Standard). Komma und Brüche erlaubt. */
export function OptionalNumberInput(
  props: NumberProps & { value: number | undefined; onChange(v: number | undefined): void },
) {
  const { label, hint, placeholder, value, onChange, className } = props
  const [text, setText] = useNumberText(value)
  const parsed = text.trim() === '' ? undefined : parseNumber(text)
  const error =
    parsed === null
      ? 'Keine gültige Zahl.'
      : parsed === undefined
        ? undefined
        : rangeError(parsed, props)
  return (
    <div className={className}>
      <Input
        label={label}
        hint={hint}
        placeholder={placeholder}
        inputMode="decimal"
        value={text}
        error={error}
        onChange={(e) => {
          const v = e.target.value.trim() === '' ? undefined : parseNumber(e.target.value)
          const ok = v !== null && (v === undefined || !rangeError(v, props))
          setText(e.target.value, ok ? v : value)
          if (ok) onChange(v)
        }}
      />
    </div>
  )
}

/** Pflicht-Zahl. Ungültige Eingaben werden angezeigt, aber nicht übernommen. */
export function NumberInput(props: NumberProps & { value: number; onChange(v: number): void }) {
  const { label, hint, placeholder, value, onChange, className } = props
  const [text, setText] = useNumberText(value)
  const parsed = parseNumber(text)
  const error = parsed === null ? 'Keine gültige Zahl.' : rangeError(parsed, props)
  return (
    <div className={className}>
      <Input
        label={label}
        hint={hint}
        placeholder={placeholder}
        inputMode="decimal"
        value={text}
        error={error}
        onChange={(e) => {
          const v = parseNumber(e.target.value)
          const ok = v !== null && !rangeError(v, props)
          setText(e.target.value, ok ? v : value)
          if (ok) onChange(v)
        }}
      />
    </div>
  )
}

/** Themen/Tags als kommagetrennte Liste */
export function TagsInput({
  label,
  hint,
  value,
  onChange,
}: {
  label: string
  hint?: string
  value: readonly string[]
  onChange(tags: string[]): void
}) {
  const [state, setState] = useState({ text: value.join(', '), value })
  let text = state.text
  if (state.value !== value) {
    text = sameTags(splitTags(state.text), value) ? state.text : value.join(', ')
    setState({ text, value })
  }
  return (
    <Input
      label={label}
      hint={hint}
      value={text}
      onChange={(e) => {
        const tags = splitTags(e.target.value)
        setState({ text: e.target.value, value: tags })
        onChange(tags)
      }}
    />
  )
}

function sameTags(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((t, i) => t === b[i])
}

/** Kleine Knöpfe ↑ ↓ ✕ für Listeneinträge */
export function ItemControls({
  index,
  count,
  name,
  minCount = 0,
  onMove,
  onRemove,
}: {
  index: number
  count: number
  /** z. B. „Antwort B“ – für die Bildschirmleser-Beschriftung */
  name: string
  minCount?: number
  onMove(to: number): void
  onRemove(): void
}) {
  return (
    <span className={styles.controls}>
      <button
        type="button"
        className={styles.iconButton}
        aria-label={`${name} nach oben`}
        disabled={index === 0}
        onClick={() => onMove(index - 1)}
      >
        ↑
      </button>
      <button
        type="button"
        className={styles.iconButton}
        aria-label={`${name} nach unten`}
        disabled={index === count - 1}
        onClick={() => onMove(index + 1)}
      >
        ↓
      </button>
      <button
        type="button"
        className={`${styles.iconButton} ${styles.remove}`}
        aria-label={`${name} entfernen`}
        disabled={count <= minCount}
        onClick={onRemove}
      >
        ✕
      </button>
    </span>
  )
}

/** Abschnitt im Formular mit Überschrift */
export function FormSection({
  title,
  hint,
  children,
}: {
  title: string
  hint?: string
  children: ReactNode
}) {
  return (
    <section className={styles.section}>
      <h3 className={styles.sectionTitle}>{title}</h3>
      {hint && <p className={styles.hint}>{hint}</p>}
      {children}
    </section>
  )
}

/** Knopf „+ …“ unter einer Liste */
export function AddButton({
  children,
  disabled,
  onClick,
}: {
  children: ReactNode
  disabled?: boolean
  onClick(): void
}) {
  return (
    <button type="button" className={styles.add} disabled={disabled} onClick={onClick}>
      + {children}
    </button>
  )
}

/** Markierung „richtig“ als Checkbox oder Radio */
export function CorrectMark({
  checked,
  radio,
  name,
  label,
  text = ['richtig?', '✓ richtig'],
  onChange,
}: {
  checked: boolean
  radio?: boolean
  name?: string
  label: string
  /** sichtbarer Text [nicht gewählt, gewählt] */
  text?: [string, string]
  onChange(checked: boolean): void
}) {
  return (
    <label className={`${styles.correct} ${checked ? styles.correctOn : ''}`}>
      <input
        type={radio ? 'radio' : 'checkbox'}
        name={name}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{checked ? text[1] : text[0]}</span>
      <span className={styles.srOnly}>{label}</span>
    </label>
  )
}
