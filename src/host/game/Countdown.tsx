import { useEffect, useState } from 'react'
import { parseServerTimestamp, remainingMs } from '../../core/clock'
import styles from './HostGame.module.css'

type Props = {
  endsAt: string | null
  /** Gesamtdauer in Sekunden (für den Ring) */
  total: number | null
  offsetMs: number
}

/** Countdown mit Serverzeit-Korrektur (CLAUDE.md 3.3). */
export function Countdown({ endsAt, total, offsetMs }: Props) {
  const [, tick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 200)
    return () => clearInterval(t)
  }, [])
  if (!endsAt) return null
  const left = remainingMs(parseServerTimestamp(endsAt), offsetMs)
  const seconds = Math.ceil(left / 1000)
  const share = total ? Math.min(1, left / (total * 1000)) : 0
  return (
    <div
      className={[styles.countdown, seconds <= 5 && styles.urgent].filter(Boolean).join(' ')}
      style={{ ['--share' as string]: share }}
      role="timer"
      aria-label={`${seconds} Sekunden übrig`}
    >
      {seconds}
    </div>
  )
}
