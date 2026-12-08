import type { HTMLAttributes } from 'react'
import styles from './Highlight.module.css'
import { toneStyle, type Tone } from './tone'

type HighlightProps = HTMLAttributes<HTMLSpanElement> & { tone?: Tone }

export function Highlight({ tone = 'yellow', className, style, ...rest }: HighlightProps) {
  return (
    <span
      className={[styles.highlight, className].filter(Boolean).join(' ')}
      style={toneStyle(tone, style)}
      {...rest}
    />
  )
}
