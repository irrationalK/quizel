import type { ButtonHTMLAttributes, ReactNode } from 'react'
import styles from './AnswerTile.module.css'
import { answerStyle } from './answerStyles'
import { ShapeIcon } from './ShapeIcon'
import { toneStyle } from './tone'

type AnswerTileProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  /** Position der Option (0 = A) – bestimmt Farbe, Form und Buchstabe */
  index: number
  children?: ReactNode
  selected?: boolean
  /** z. B. nicht gewählte Optionen nach der Abgabe */
  dimmed?: boolean
}

/** Antwortfläche mit Farbe + Form + Buchstabe. */
export function AnswerTile({
  index,
  children,
  selected = false,
  dimmed = false,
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
      <span className={styles.marker}>
        <ShapeIcon shape={a.shape} className={styles.icon} />
        <span className={styles.letter}>{a.letter}</span>
        <span className="visually-hidden">({a.shapeLabel})</span>
      </span>
      {children && <span className={styles.text}>{children}</span>}
      {selected && (
        <span className={styles.check} aria-hidden="true">
          ✓
        </span>
      )}
    </button>
  )
}
