import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import styles from './FitStage.module.css'

/** Kleinste Verkleinerung; darunter wäre es aus 8 m nicht mehr lesbar. */
const MIN_SCALE = 0.4
/** Höchstens so viel breiter umbrechen, sonst wirkt alles auseinandergezogen. */
const MAX_WIDEN = 1.15

/**
 * Beamer: Inhalt nie scrollen. Passt er nicht in die verfügbare Höhe, wird er gleichmäßig
 * verkleinert (transform: scale). Damit Text die gewonnene Breite nutzt, bekommt der Inhalt
 * die Breite `verfügbar / Faktor` und wird neu umbrochen.
 */
export function FitStage({ children }: { children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)

  useLayoutEffect(() => {
    const box = outer.current
    const content = inner.current
    if (!box || !content) return
    let current = 1
    const fit = () => {
      const width = box.clientWidth
      const height = box.clientHeight
      if (!width || !height) return
      let s = 1
      content.style.width = `${width}px`
      // einige Runden: breiter umbrechen macht den Inhalt niedriger
      for (let i = 0; i < 5; i++) {
        const natural = content.offsetHeight
        const next = Math.max(MIN_SCALE, Math.min(1, height / natural))
        if (Math.abs(next - s) < 0.005) {
          s = next
          break
        }
        s = next
        content.style.width = `${width * Math.min(MAX_WIDEN, 1 / s)}px`
      }
      // Sicherheit: falls der breitere Umbruch doch höher wurde
      if (content.offsetHeight * s > height + 1) {
        s = Math.max(MIN_SCALE, height / content.offsetHeight)
      }
      if (Math.abs(s - current) > 0.002) {
        current = s
        setScale(s)
      }
    }
    fit()
    if (typeof ResizeObserver === 'undefined') return
    // Größe des Bereichs oder des Inhalts (z. B. Graph geladen, neue Spieler) ändert sich
    let frame = 0
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(fit)
    })
    observer.observe(box)
    for (const child of Array.from(content.children)) observer.observe(child)
    const mutations = new MutationObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(fit)
    })
    mutations.observe(content, { childList: true, subtree: true })
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      mutations.disconnect()
    }
  }, [])

  return (
    <div ref={outer} className={styles.outer}>
      <div className={styles.clip}>
        <div
          ref={inner}
          className={styles.inner}
          style={{ transform: `translate(-50%, -50%)${scale < 1 ? ` scale(${scale})` : ''}` }}
          data-scale={scale.toFixed(3)}
        >
          {children}
        </div>
      </div>
    </div>
  )
}
