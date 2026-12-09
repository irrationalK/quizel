import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

export type SaveStatus = 'saved' | 'pending' | 'saving' | 'error'

/**
 * Speichert `value` automatisch, kurz nachdem sich nichts mehr ändert.
 * Speichervorgänge laufen nacheinander; der jeweils neueste Stand gewinnt.
 */
export function useAutosave<T>(value: T | null, save: (value: T) => Promise<void>, delayMs = 1000) {
  const [status, setStatus] = useState<SaveStatus>('saved')
  const [error, setError] = useState<string | null>(null)
  const latest = useRef(value)
  const saved = useRef(value)
  const running = useRef<Promise<void> | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // neuester Stand für Timer und Speichern beim Verlassen
  useLayoutEffect(() => {
    latest.current = value
  })

  const flush = useCallback((): Promise<void> => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    // läuft schon: die Schleife übernimmt anschließend den neuesten Stand
    if (running.current) return running.current
    const run = async () => {
      for (;;) {
        const v = latest.current
        if (v === null || v === saved.current) {
          setStatus('saved')
          return
        }
        setStatus('saving')
        try {
          await save(v)
          saved.current = v
          setError(null)
        } catch (e) {
          setError(e instanceof Error ? e.message : String(e))
          setStatus('error')
          return
        }
      }
    }
    running.current = run().finally(() => {
      running.current = null
    })
    return running.current
  }, [save])

  /** Stand nach dem Laden als gespeichert markieren */
  const reset = useCallback((v: T) => {
    latest.current = v
    saved.current = v
    setStatus('saved')
  }, [])

  useEffect(() => {
    if (value === null || value === saved.current) return
    setStatus('pending')
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush(), delayMs)
  }, [value, delayMs, flush])

  // Ungespeicherte Änderungen: beim Verlassen nachfragen
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (latest.current !== saved.current) e.preventDefault()
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [])

  // Beim Verlassen der Seite (Router) noch speichern
  useEffect(
    () => () => {
      if (latest.current !== saved.current) void flush()
    },
    [flush],
  )

  return { status, error, flush, reset }
}
