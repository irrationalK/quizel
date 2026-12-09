import styles from './NumberKeypad.module.css'

export type KeypadKey = {
  label: string
  insert?: string
  action?: 'back'
  aria?: string
  op?: boolean
}

function keys(points: boolean): KeypadKey[] {
  return [
    { label: '7' },
    { label: '8' },
    { label: '9' },
    { label: '⌫', action: 'back', aria: 'Löschen', op: true },
    { label: '4' },
    { label: '5' },
    { label: '6' },
    { label: '/', aria: 'Bruchstrich', op: true },
    { label: '1' },
    { label: '2' },
    { label: '3' },
    { label: '−', insert: '-', aria: 'Minus', op: true },
    { label: '0' },
    { label: ',', aria: 'Komma', op: true },
    ...(points ? [{ label: '|', aria: 'Trennstrich für Punkte', op: true }] : []),
  ]
}

/** Bildschirm-Tastatur für Zahlen, Brüche und Punkte (vermeidet die Handy-Tastatur). */
export function NumberKeypad({
  points,
  disabled,
  onKey,
}: {
  points: boolean
  disabled: boolean
  onKey(key: { insert: string } | { action: 'back' }): void
}) {
  return (
    <div className={styles.pad} role="group" aria-label="Zahlentastatur">
      {keys(points).map((k) => (
        <button
          key={k.label}
          type="button"
          className={[styles.key, k.op && styles.op].filter(Boolean).join(' ')}
          aria-label={k.aria ?? k.label}
          disabled={disabled}
          // Fokus im Eingabefeld lassen
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => onKey(k.action ? { action: k.action } : { insert: k.insert ?? k.label })}
        >
          {k.label}
        </button>
      ))}
    </div>
  )
}
