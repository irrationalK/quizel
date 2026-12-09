import type { Tone } from './tone'

export type AnswerStyle = { letter: string; tone: Tone }

/** Antwortoptionen: immer Farbe + Buchstabe, siehe CLAUDE.md 5.3. */
export const ANSWER_STYLES: readonly AnswerStyle[] = [
  { letter: 'A', tone: 'red' },
  { letter: 'B', tone: 'blue' },
  { letter: 'C', tone: 'yellow' },
  { letter: 'D', tone: 'green' },
  { letter: 'E', tone: 'red-soft' },
  { letter: 'F', tone: 'blue-soft' },
]

export function answerStyle(index: number): AnswerStyle {
  return ANSWER_STYLES[index % ANSWER_STYLES.length]
}
