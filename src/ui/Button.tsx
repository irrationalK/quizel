import type { ButtonHTMLAttributes } from 'react'
import styles from './Button.module.css'
import { toneStyle, type Tone } from './tone'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: Tone
  size?: 'sm' | 'md' | 'lg'
  block?: boolean
}

export function Button({
  tone = 'yellow',
  size = 'md',
  block = false,
  type = 'button',
  className,
  style,
  ...rest
}: ButtonProps) {
  const classes = [styles.button, size !== 'md' && styles[size], block && styles.block, className]
    .filter(Boolean)
    .join(' ')
  return <button type={type} className={classes} style={toneStyle(tone, style)} {...rest} />
}
