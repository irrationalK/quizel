import { MouseSensor, TouchSensor, useSensor, useSensors } from '@dnd-kit/core'

/**
 * Sensoren für „antippen oder ziehen“:
 * Maus ab 5 px Bewegung; am Handy kurz halten (150 ms) und ziehen –
 * ein normales Wischen scrollt weiter die Seite, ein kurzes Tippen bleibt ein Klick.
 */
export function useTapOrDragSensors() {
  return useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
  )
}
