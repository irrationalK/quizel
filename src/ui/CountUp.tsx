import { useEffect, useRef, useState } from 'react'
import { motionAllowed } from './motion'

const format0 = (n: number) => n.toLocaleString('de-DE')

/** Zahl, die weich auf `value` zählt: beim Erscheinen ab `from`, später ab dem alten Wert. */
export function CountUp({
  value,
  from = value,
  ms = 700,
  format = format0,
}: {
  value: number
  from?: number
  ms?: number
  format?(n: number): string
}) {
  const [shown, setShown] = useState(() => (motionAllowed() ? from : value))
  const current = useRef(shown)

  useEffect(() => {
    const start = current.current
    if (start === value) return
    const show = (n: number) => {
      current.current = n
      setShown(n)
    }
    let frame = 0
    const began = performance.now()
    const tick = (now: number) => {
      const t = motionAllowed() ? Math.min(1, Math.max(0, now - began) / ms) : 1
      show(Math.round(start + (value - start) * (1 - (1 - t) ** 3)))
      if (t < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, ms])

  return <>{format(shown)}</>
}
