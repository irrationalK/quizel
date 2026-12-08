import type { HTMLAttributes } from 'react'
import styles from './Sticker.module.css'
import { toneStyle, type Tone } from './tone'

type StickerProps = HTMLAttributes<HTMLSpanElement> & {
  tone?: Tone
  /** Drehung in Grad, −3 bis 3 */
  rotate?: number
  size?: 'md' | 'lg'
}

export function Sticker({
  tone = 'yellow',
  rotate = -2,
  size = 'md',
  className,
  style,
  ...rest
}: StickerProps) {
  const r = Math.max(-3, Math.min(3, rotate))
  const classes = [styles.sticker, size === 'lg' && styles.lg, className].filter(Boolean).join(' ')
  return (
    <span
      className={classes}
      style={toneStyle(tone, { ['--rotate' as string]: `${r}deg`, ...style })}
      {...rest}
    />
  )
}
