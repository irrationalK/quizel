import { useEffect, useRef } from 'react'

/**
 * Meldet den aktuellen, noch nicht abgeschickten Stand nach außen („letzter Stand wird
 * gewertet“). Gemeldet wird erst, wenn sich der Stand gegenüber dem Anfang ändert;
 * `null` = gerade keine gültige Antwort (dann bleibt der letzte gemeldete Stand).
 */
export function useDraft<A>(answer: A | null, onDraft: ((answer: A) => void) | undefined) {
  const key = answer === null ? null : JSON.stringify(answer)
  const last = useRef(key)
  const latest = useRef({ answer, onDraft })
  useEffect(() => {
    latest.current = { answer, onDraft }
  })
  useEffect(() => {
    if (key === last.current) return
    last.current = key
    const { answer: current, onDraft: report } = latest.current
    if (current !== null && report) report(current)
  }, [key])
}
