import { useEffect, useState } from 'react'
import { measureClockOffset } from './serverTime'

/**
 * Uhrabweichung Server − Gerät (CLAUDE.md 3.3). Wird beim Start und nach dem
 * Entsperren bzw. Zurückwechseln in den Tab neu gemessen (Handy-Uhren springen dabei).
 */
export function useClockOffset(): number {
  const [offsetMs, setOffset] = useState(0)
  useEffect(() => {
    let active = true
    const measure = () =>
      measureClockOffset().then(
        (m) => active && setOffset(m.offsetMs),
        () => undefined,
      )
    void measure()
    const onVisible = () => {
      if (document.visibilityState === 'visible') void measure()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])
  return offsetMs
}
