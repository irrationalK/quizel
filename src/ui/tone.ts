import type { CSSProperties } from 'react'

/** Füllfarben aus den Design-Tokens. */
export type Tone =
  | 'yellow'
  | 'yellow-soft'
  | 'red'
  | 'red-soft'
  | 'blue'
  | 'blue-soft'
  | 'green'
  | 'green-soft'
  | 'paper'
  | 'sand'

export const TONES: readonly Tone[] = [
  'yellow',
  'yellow-soft',
  'red',
  'red-soft',
  'blue',
  'blue-soft',
  'green',
  'green-soft',
  'paper',
  'sand',
]

/** Setzt die CSS-Variable `--tone`, die die Komponenten als Füllung nutzen. */
export function toneStyle(tone: Tone, style?: CSSProperties): CSSProperties {
  return { ['--tone' as string]: `var(--${tone})`, ...style }
}
