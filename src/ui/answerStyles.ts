import type { Tone } from './tone'

export type AnswerStyle = { letter: string; tone: Tone }

/**
 * Antwortoptionen: immer Farbe + Buchstabe, siehe CLAUDE.md 5.3.
 * Eigene Palette (--answer-*), damit sie nie mit Rückmeldung oder Buttons verwechselt wird.
 */
export const ANSWER_STYLES: readonly AnswerStyle[] = [
  { letter: 'A', tone: 'answer-a' },
  { letter: 'B', tone: 'answer-b' },
  { letter: 'C', tone: 'answer-c' },
  { letter: 'D', tone: 'answer-d' },
  { letter: 'E', tone: 'answer-e' },
  { letter: 'F', tone: 'answer-f' },
]

export function answerStyle(index: number): AnswerStyle {
  return ANSWER_STYLES[index % ANSWER_STYLES.length]
}
