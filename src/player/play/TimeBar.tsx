import { useEffect, useState } from 'react'
import { parseServerTimestamp, remainingMs } from '../../core/clock'
import styles from './Play.module.css'

/** Restzeit als schrumpfender Balken mit Sekunden (Serverzeit-korrigiert). */
export function TimeBar({
  endsAt,
  total,
  offsetMs,
}: {
  endsAt: string | null
  total: number | null
  offsetMs: number
}) {
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 250)
    return () => clearInterval(t)
  }, [])
  if (!endsAt || !total) return null
  const left = remainingMs(parseServerTimestamp(endsAt), offsetMs)
  const seconds = Math.ceil(left / 1000)
  return (
    <div className={styles.timeBar} role="timer" aria-label={`${seconds} Sekunden übrig`}>
      <span
        className={[styles.timeFill, seconds <= 5 && styles.timeUrgent].filter(Boolean).join(' ')}
        style={{ width: `${Math.min(100, (left / (total * 1000)) * 100)}%` }}
      />
      <span className={styles.timeText}>{seconds} s</span>
    </div>
  )
}
