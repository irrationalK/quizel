import type { Tone } from './tone'

export type AnswerShape = 'triangle' | 'diamond' | 'circle' | 'square' | 'star' | 'hexagon'

export type AnswerStyle = { letter: string; tone: Tone; shape: AnswerShape; shapeLabel: string }

/** Antwortoptionen: immer Farbe + Form + Buchstabe (farbenblind-tauglich), siehe CLAUDE.md 5.3. */
export const ANSWER_STYLES: readonly AnswerStyle[] = [
  { letter: 'A', tone: 'red', shape: 'triangle', shapeLabel: 'Dreieck' },
  { letter: 'B', tone: 'blue', shape: 'diamond', shapeLabel: 'Raute' },
  { letter: 'C', tone: 'yellow', shape: 'circle', shapeLabel: 'Kreis' },
  { letter: 'D', tone: 'green', shape: 'square', shapeLabel: 'Quadrat' },
  { letter: 'E', tone: 'red-soft', shape: 'star', shapeLabel: 'Stern' },
  { letter: 'F', tone: 'blue-soft', shape: 'hexagon', shapeLabel: 'Sechseck' },
]

export function answerStyle(index: number): AnswerStyle {
  return ANSWER_STYLES[index % ANSWER_STYLES.length]
}
