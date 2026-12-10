import type { Modifier } from '@dnd-kit/core'
import { getEventCoordinates } from '@dnd-kit/utilities'

/** Zieh-Vorschau rechts unterhalb des Zeigers, damit das Ziel lesbar bleibt */
export const besideCursor: Modifier = ({ activatorEvent, draggingNodeRect, transform }) => {
  if (!activatorEvent || !draggingNodeRect) return transform
  const start = getEventCoordinates(activatorEvent)
  if (!start) return transform
  return {
    ...transform,
    x: transform.x + start.x - draggingNodeRect.left + 14,
    y: transform.y + start.y - draggingNodeRect.top + 14,
  }
}
