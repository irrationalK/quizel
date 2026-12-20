import { useCallback, useEffect, useRef } from 'react'

const DEBOUNCE_MS = 800

/**
 * Angefangene Eingabe speichern (wie die Entwürfe in Quizel): nach kurzer Pause und sofort
 * beim Verlassen bzw. Sperren des Bildschirms. Fehler sind ohne Bedeutung.
 */
export function useDraft(save: (index: number, payload: unknown) => Promise<void>) {
  const pending = useRef<{ index: number; payload: unknown } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const p = pending.current
    pending.current = null
    if (p) save(p.index, p.payload).catch(() => undefined)
  }, [save])

  const update = useCallback(
    (index: number, payload: unknown) => {
      pending.current = { index, payload }
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(flush, DEBOUNCE_MS)
    },
    [flush],
  )

  const cancel = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    pending.current = null
  }, [])

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [flush])

  return { update, cancel, flush }
}
