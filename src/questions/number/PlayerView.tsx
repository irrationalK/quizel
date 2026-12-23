import { useEffect, useMemo, useRef, useState } from 'react'
import { formatValue, parseValue, type NumberValue } from '../../core/parseNumber'
import { MathText } from '../../math/MathText'
import { Button } from '../../ui'
import type { PlayerViewProps } from '../types'
import styles from './Number.module.css'
import { NumberKeypad } from './NumberKeypad'
import type { NumberAnswer, NumberField, NumberPublic } from './schema'
import { useDraft } from '../shared/useDraft'

const MAX_LENGTH = 30

type Parsed = { value: NumberValue | null; status: string; invalid: boolean }

function parseField(text: string, field: NumberField): Parsed {
  if (text.trim() === '') return { value: null, status: '', invalid: false }
  const value = parseValue(text, field.kind)
  if (value === null) {
    return {
      value: null,
      invalid: true,
      status:
        field.kind === 'point' ? 'Punkt so eingeben: 2|0' : 'Nicht lesbar – z. B. 0,5 oder 1/2',
    }
  }
  // Brüche und Punkte zur Kontrolle ausgerechnet anzeigen
  const shown = formatValue(value)
  const plain = text.replace(/\s/g, '').replaceAll('-', '−')
  return { value, invalid: false, status: shown !== plain ? `= ${shown}` : '' }
}

/** Touch-Geräte: eigene Tastatur statt Handy-Tastatur */
function useCoarsePointer(): boolean {
  return useMemo(
    () => typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches,
    [],
  )
}

export function NumberPlayerView({
  data,
  disabled,
  onSubmit,
  initialAnswer,
  submitLabel,
  onDraft,
}: PlayerViewProps<NumberPublic, NumberAnswer>) {
  // Teamrunde: eigene Eingaben aus Runde 1 vorausfüllen
  const [texts, setTexts] = useState<string[]>(() =>
    data.fields.map((_, i) => {
      const v = initialAnswer && 'values' in initialAnswer ? initialAnswer.values[i] : null
      return v == null ? '' : formatValue(v)
    }),
  )
  const [active, setActive] = useState(0)
  const [choseNone, setChoseNone] = useState(() => !!initialAnswer && 'none' in initialAnswer)
  const inputs = useRef<(HTMLInputElement | null)[]>([])
  const coarse = useCoarsePointer()
  const parsed = data.fields.map((f, i) => parseField(texts[i] ?? '', f))
  const anyValue = parsed.some((p) => p.value !== null)
  const anyInvalid = parsed.some((p) => p.invalid)
  const hasPoints = data.fields.some((f) => f.kind === 'point')

  useEffect(() => {
    // nicht in der Vorschau (iframe): Fokus und Scrollposition gehören dem Editor
    if (!coarse && window.self === window.top) inputs.current[0]?.focus()
  }, [coarse])

  function setText(i: number, text: string) {
    setTexts((t) => t.map((old, j) => (j === i ? text.slice(0, MAX_LENGTH) : old)))
  }

  function onKey(key: { insert: string } | { action: 'back' }) {
    const current = texts[active] ?? ''
    const input = inputs.current[active]
    // Am Computer an der Cursorposition einfügen, am Handy immer am Ende
    const focused = !coarse && input && document.activeElement === input
    const start = focused ? (input.selectionStart ?? current.length) : current.length
    const end = focused ? (input.selectionEnd ?? current.length) : current.length
    let next: string
    let caret: number
    if ('action' in key) {
      const from = start === end ? Math.max(0, start - 1) : start
      next = current.slice(0, from) + current.slice(end)
      caret = from
    } else {
      next = current.slice(0, start) + key.insert + current.slice(end)
      caret = start + key.insert.length
    }
    setText(active, next)
    if (focused) requestAnimationFrame(() => input.setSelectionRange(caret, caret))
  }

  function submit() {
    if (disabled || !anyValue || anyInvalid) return
    onSubmit({ values: parsed.map((p) => p.value) })
  }

  useDraft<NumberAnswer>(
    anyValue && !anyInvalid ? { values: parsed.map((p) => p.value) } : null,
    onDraft,
  )
  return (
    <div className={styles.wrap}>
      {(data.unordered || data.fields.length > 1) && (
        <p className={styles.hints}>
          {data.unordered
            ? 'Reihenfolge egal.'
            : 'Trage die Werte in der angegebenen Reihenfolge ein.'}
        </p>
      )}
      <form
        className={styles.fields}
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        {data.fields.map((f, i) => {
          const p = parsed[i]
          const statusId = `number-status-${i}`
          return (
            <div key={i} className={styles.row}>
              <label className={styles.label} htmlFor={`number-field-${i}`}>
                <MathText text={f.label} /> =
              </label>
              <input
                id={`number-field-${i}`}
                ref={(el) => {
                  inputs.current[i] = el
                }}
                className={[
                  styles.input,
                  active === i && !disabled && styles.active,
                  p.invalid && styles.invalid,
                ]
                  .filter(Boolean)
                  .join(' ')}
                value={texts[i]}
                placeholder={f.kind === 'point' ? 'x|y' : ''}
                inputMode="none"
                readOnly={coarse}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                disabled={disabled}
                aria-invalid={p.invalid || undefined}
                aria-describedby={statusId}
                onFocus={() => setActive(i)}
                onClick={() => setActive(i)}
                onChange={(e) => setText(i, e.target.value)}
              />
              <p id={statusId} className={styles.status} aria-live="polite">
                {p.status}
              </p>
            </div>
          )
        })}
      </form>
      {/* Am Computer zusätzlich zur normalen Tastatur nutzbar */}
      {!disabled && <NumberKeypad points={hasPoints} disabled={disabled} onKey={onKey} />}
      <div className={styles.actions}>
        {data.allowNone && (
          <Button
            tone="paper"
            size="lg"
            disabled={disabled}
            aria-pressed={choseNone}
            onClick={() => {
              setChoseNone(true)
              onSubmit({ none: true })
            }}
          >
            Keine Lösung
          </Button>
        )}
        <Button size="lg" disabled={disabled || !anyValue || anyInvalid} onClick={submit}>
          {submitLabel ?? 'Abgeben'}
        </Button>
      </div>
    </div>
  )
}
