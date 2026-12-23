import { useRef, type ReactNode } from 'react'
import { useSoftExit } from './motion'
import styles from './Toast.module.css'
import { toneStyle, type Tone } from './tone'

/**
 * Kurze Einblendung am unteren Rand (Erfolgsmeldung, „Rückgängig“). Liegt über der Seite,
 * damit beim Kommen und Gehen nichts verrutscht. `null` = nichts zeigen.
 */
export function Toast({ children, tone = 'green-soft' }: { children: ReactNode; tone?: Tone }) {
  if (!children) return null
  return (
    <ToastBox key={typeof children === 'string' ? children : undefined} tone={tone}>
      {children}
    </ToastBox>
  )
}

function ToastBox({ children, tone }: { children: ReactNode; tone: Tone }) {
  const box = useRef<HTMLDivElement>(null)
  useSoftExit(box)
  return (
    <div ref={box} role="status" className={styles.toast} style={toneStyle(tone)}>
      {children}
    </div>
  )
}
