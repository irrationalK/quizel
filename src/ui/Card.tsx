import type { HTMLAttributes } from 'react'
import styles from './Card.module.css'
import { toneStyle, type Tone } from './tone'

type CardProps = HTMLAttributes<HTMLDivElement> & {
  tone?: Tone
  padding?: 'sm' | 'md' | 'lg'
  /** Kurze „Aufploppen“-Animation beim Erscheinen */
  pop?: boolean
}

export function Card({
  tone = 'paper',
  padding = 'md',
  pop = false,
  className,
  style,
  ...rest
}: CardProps) {
  const classes = [styles.card, styles[`pad-${padding}`], pop && 'pop-in', className]
    .filter(Boolean)
    .join(' ')
  return <div className={classes} style={toneStyle(tone, style)} {...rest} />
}
