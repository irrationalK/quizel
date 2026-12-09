import type { Tone } from './tone'

export type AnswerStyle = { letter: string; tone: Tone }

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'] as const

/**
 * Antwortoptionen: alle im selben Gelb, unterschieden durch den Buchstaben (CLAUDE.md 5.3).
 * Grün/Rot bleiben der Rückmeldung (richtig/falsch) vorbehalten.
 */
export const ANSWER_STYLES: readonly AnswerStyle[] = LETTERS.map((letter) => ({
  letter,
  tone: 'yellow',
}))

export function answerStyle(index: number): AnswerStyle {
  return ANSWER_STYLES[index % ANSWER_STYLES.length]
}
