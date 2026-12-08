import styles from './ResultBadge.module.css'
import { toneStyle, type Tone } from './tone'

export type ResultKind = 'correct' | 'partial' | 'wrong'

const RESULT: Record<ResultKind, { tone: Tone; symbol: string; label: string }> = {
  correct: { tone: 'green', symbol: '✓', label: 'Richtig' },
  partial: { tone: 'yellow', symbol: '½', label: 'Teilweise richtig' },
  wrong: { tone: 'red', symbol: '✗', label: 'Falsch' },
}

/** Richtig/teilweise/falsch – immer Farbe + Symbol + Text, nie nur Farbe. */
export function ResultBadge({ kind, label }: { kind: ResultKind; label?: string }) {
  const r = RESULT[kind]
  return (
    <span className={styles.badge} style={toneStyle(r.tone)}>
      <span className={styles.symbol} aria-hidden="true">
        {r.symbol}
      </span>
      {label ?? r.label}
    </span>
  )
}
