import { MathText } from '../../math/MathText'
import { Sticker } from '../../ui'
import { OptionBars } from '../shared/OptionBars'
import type { HostViewProps } from '../types'
import { keyLabel, topAnswers } from './distribution'
import styles from './Number.module.css'
import type { NumberPublic } from './schema'

/** Höchstens so viele verschiedene Antworten als Balken, Rest als „andere“ */
export const MAX_BARS = 6

/** Beamer: Eingabefelder; im Status 'closed' die häufigsten Antworten ohne Lösung. */
export function NumberHostView({ data, distribution }: HostViewProps<NumberPublic>) {
  if (distribution) {
    const top = topAnswers(distribution.counts, MAX_BARS)
    if (top.keys.length === 0) return <p className={styles.empty}>Noch keine Antworten.</p>
    return (
      <OptionBars
        options={top.keys.map((key) => ({ key, text: keyLabel(key) }))}
        counts={top.counts}
        total={distribution.total}
      />
    )
  }
  return (
    <div>
      <div className={styles.hostFields}>
        {data.fields.map((f, i) => (
          <span key={i} className={styles.hostField}>
            <MathText text={f.label} /> = <span className={styles.hostBox} aria-hidden="true" />
          </span>
        ))}
      </div>
      {(data.unordered || data.allowNone) && (
        <div className={styles.hostHints}>
          {data.unordered && (
            <Sticker tone="paper" rotate={-2}>
              Reihenfolge egal
            </Sticker>
          )}
          {data.allowNone && (
            <Sticker tone="paper" rotate={2}>
              „Keine Lösung“ möglich
            </Sticker>
          )}
        </div>
      )}
    </div>
  )
}
