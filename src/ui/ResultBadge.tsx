import styles from './ResultBadge.module.css'
import { SymbolIcon, type SymbolKind } from './SymbolIcon'
import { toneStyle, type Tone } from './tone'

export type ResultKind = 'correct' | 'partial' | 'wrong'

const RESULT: Record<ResultKind, { tone: Tone; symbol: SymbolKind | '½'; label: string }> = {
  correct: { tone: 'green', symbol: 'check', label: 'Richtig' },
  partial: { tone: 'yellow', symbol: '½', label: 'Teilweise richtig' },
  wrong: { tone: 'red', symbol: 'cross', label: 'Falsch' },
}

/** Richtig/teilweise/falsch – immer Farbe + Symbol + Text, nie nur Farbe. */
export function ResultBadge({
  kind,
  label,
  pop = false,
}: {
  kind: ResultKind
  label?: string
  /** beim Erscheinen aufploppen (Ergebnis am Handy) */
  pop?: boolean
}) {
  const r = RESULT[kind]
  return (
    <span
      className={pop ? `${styles.badge} pop-strong` : styles.badge}
      style={toneStyle(r.tone)}
      data-result={kind}
    >
      <span className={styles.symbol} aria-hidden="true">
        {r.symbol === '½' ? r.symbol : <SymbolIcon kind={r.symbol} />}
      </span>
      {label ?? r.label}
    </span>
  )
}
