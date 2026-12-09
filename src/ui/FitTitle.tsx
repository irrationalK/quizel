import { useLayoutEffect, useRef, type ReactNode } from 'react'
import styles from './FitTitle.module.css'

/**
 * Überschrift, die ihre Schriftgröße verkleinert, bis das längste Wort in die Breite passt
 * (z. B. „Darstellungswechsel“ am Handy). Reicht auch die kleinste Größe nicht, wird umbrochen.
 */
export function FitTitle({
  children,
  as: Tag = 'h1',
  minScale = 0.55,
  className,
}: {
  children: ReactNode
  as?: 'h1' | 'h2'
  minScale?: number
  className?: string
}) {
  const ref = useRef<HTMLHeadingElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => {
      el.style.fontSize = ''
      el.classList.add(styles.measuring)
      const base = parseFloat(getComputedStyle(el).fontSize)
      if (base > 0) {
        let size = base
        // scrollWidth > clientWidth: ein Wort ragt über den Rand
        while (el.scrollWidth > el.clientWidth + 1 && size > base * minScale) {
          size = Math.max(base * minScale, size - 1)
          el.style.fontSize = `${size}px`
        }
        // etwas Luft lassen: sonst trennt der Browser wegen Bruchteilen eines Pixels doch
        if (size < base) el.style.fontSize = `${Math.max(base * minScale, size * 0.97)}px`
      }
      el.classList.remove(styles.measuring)
    }
    fit()
    // Schriften laden asynchron: mit der Ersatzschrift gemessen wäre das Ergebnis zu breit/zu schmal
    let alive = true
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined
    const refit = () => {
      if (alive) fit()
    }
    void fonts?.ready.then(refit)
    fonts?.addEventListener?.('loadingdone', refit)
    const stop = () => {
      alive = false
      fonts?.removeEventListener?.('loadingdone', refit)
    }
    if (typeof ResizeObserver === 'undefined') return stop
    let width = el.clientWidth
    const observer = new ResizeObserver(() => {
      // nur auf Breitenänderungen reagieren (die eigene Höhe ändert sich beim Anpassen)
      if (el.clientWidth === width) return
      width = el.clientWidth
      fit()
    })
    observer.observe(el)
    return () => {
      stop()
      observer.disconnect()
    }
  }, [children, minScale])

  return (
    <Tag ref={ref} className={[styles.title, className].filter(Boolean).join(' ')}>
      {children}
    </Tag>
  )
}
