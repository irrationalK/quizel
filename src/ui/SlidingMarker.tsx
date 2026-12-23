import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import styles from './SlidingMarker.module.css'

type Box = { left: number; top: number; width: number; height: number }

const same = (a: Box | null, b: Box | null) =>
  a === b ||
  (!!a &&
    !!b &&
    a.left === b.left &&
    a.top === b.top &&
    a.width === b.width &&
    a.height === b.height)

/**
 * Pastellgelbe Markierung der aktiven Auswahl, gleitet beim Wechsel (Navigation, Umschalter).
 * Gehört als erstes Kind in den Behälter (`position: relative`), danach die Einträge;
 * `active` ist der Index des Eintrags, −1 = keiner.
 */
export function SlidingMarker({
  container,
  active,
}: {
  container: RefObject<HTMLElement | null>
  active: number
}) {
  const [{ box, slide }, setState] = useState<{ box: Box | null; slide: boolean }>({
    box: null,
    slide: false,
  })
  const marker = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const el = container.current ?? marker.current?.parentElement
    if (!el) return
    const measure = () => {
      const item = active >= 0 ? (el.children[active + 1] as HTMLElement | undefined) : undefined
      // Breite 0 = gerade ausgeblendet (z. B. zugeklappter Bereich)
      const next =
        item && item.offsetWidth > 0
          ? {
              left: item.offsetLeft,
              top: item.offsetTop,
              width: item.offsetWidth,
              height: item.offsetHeight,
            }
          : null
      // beim ersten Erscheinen nicht von links hereingleiten
      setState((s) => (same(s.box, next) ? s : { box: next, slide: !!s.box && !!next }))
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [container, active])

  return (
    <span
      ref={marker}
      aria-hidden="true"
      className={slide ? `${styles.marker} ${styles.sliding}` : styles.marker}
      style={
        box
          ? {
              width: box.width,
              height: box.height,
              transform: `translate(${box.left}px, ${box.top}px)`,
            }
          : { opacity: 0 }
      }
    />
  )
}
