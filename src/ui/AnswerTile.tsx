import type { ButtonHTMLAttributes, ReactNode } from 'react'
import styles from './AnswerTile.module.css'
import { answerStyle } from './answerStyles'
import { SymbolIcon } from './SymbolIcon'
import { toneStyle } from './tone'

type AnswerTileProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  /** Position der Option (0 = A) – bestimmt Farbe und Buchstabe */
  index: number
  children?: ReactNode
  selected?: boolean
  /** z. B. nicht gewählte Optionen nach der Abgabe */
  dimmed?: boolean
  /** Teamrunde: so viele im Team haben diese Option in Runde 1 gewählt */
  teamCount?: number | null
}

/** Antwortfläche mit Farbe + Buchstabe. */
export function AnswerTile({
  index,
  children,
  selected = false,
  dimmed = false,
  teamCount = null,
  className,
  style,
  ...rest
}: AnswerTileProps) {
  const a = answerStyle(index)
  const classes = [styles.tile, selected && styles.selected, dimmed && styles.dimmed, className]
    .filter(Boolean)
    .join(' ')
  return (
    <button
      type="button"
      className={classes}
      style={toneStyle(a.tone, style)}
      aria-pressed={selected}
      {...rest}
    >
      <span className={styles.letter}>{a.letter}</span>
      {children && <span className={styles.text}>{children}</span>}
      {teamCount != null && (
        <span
          className={[styles.team, teamCount === 0 && styles.teamNone].filter(Boolean).join(' ')}
          aria-label={`${teamCount} aus deinem Team`}
        >
          {teamCount}×
        </span>
      )}
      {selected && (
        <span className={styles.check} aria-hidden="true">
          <SymbolIcon kind="check" />
        </span>
      )}
    </button>
  )
}
