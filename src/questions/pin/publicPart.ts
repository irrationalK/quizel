import type { PinPublic, PinQuestion } from './schema'

/** Nur das Brett und die erlaubte Zahl an Pins – keine Ziele. */
export function pinPublicPart(q: PinQuestion): PinPublic {
  return {
    board: q.board,
    maxPins: q.maxPins,
    targetCount: q.showPinCount ? q.targets.length : null,
  }
}
