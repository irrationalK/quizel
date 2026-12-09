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
  | 'answer-a'
  | 'answer-b'
  | 'answer-c'
  | 'answer-d'
  | 'answer-e'
  | 'answer-f'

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
  'answer-a',
  'answer-b',
  'answer-c',
  'answer-d',
  'answer-e',
  'answer-f',
]

/** Setzt die CSS-Variable `--tone`, die die Komponenten als Füllung nutzen. */
export function toneStyle(tone: Tone, style?: CSSProperties): CSSProperties {
  return { ['--tone' as string]: `var(--${tone})`, ...style }
}
