import { useLayoutEffect, useRef, type RefObject } from 'react'
import { motionAllowed } from './motion'

type Point = { x: number; y: number }
type Place = Point & { el: HTMLElement; group: string; groupAt: Point }

const GLIDE = { duration: 420, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' }
const POP = { duration: 240, easing: 'cubic-bezier(0.34, 1.56, 0.64, 1)' }

/** Lage im Behälter ohne laufende Animationen (transform zählt bei offset* nicht mit) */
function offsetIn(el: HTMLElement, root: HTMLElement): Point {
  let x = 0
  let y = 0
  for (let e: HTMLElement | null = el; e && e !== root; e = e.offsetParent as HTMLElement | null) {
    x += e.offsetLeft
    y += e.offsetTop
  }
  return { x, y }
}

/** Lage aller Elemente mit `data-glide` */
function measure(root: HTMLElement) {
  const places = new Map<string, Place>()
  for (const el of root.querySelectorAll<HTMLElement>('[data-glide]')) {
    const groupEl = el.closest<HTMLElement>('[data-glide-group]')
    places.set(el.dataset.glide!, {
      el,
      ...offsetIn(el, root),
      group: groupEl?.dataset.glideGroup ?? '',
      groupAt: groupEl ? offsetIn(groupEl, root) : { x: 0, y: 0 },
    })
  }
  return places
}

/**
 * Elemente mit `data-glide="<id>"` gleiten an ihren neuen Platz, wenn sie beim Rendern
 * umsortiert wurden – auch zwischen Gruppen (`data-glide-group`); neue ploppen auf.
 * Der Behälter braucht `position: relative`. `placedRef`: gerade von Hand abgelegt, gleitet nicht.
 */
export function useGlide(
  container: RefObject<HTMLElement | null>,
  placedRef: RefObject<string | null>,
) {
  const last = useRef(new Map<string, Place>())

  // Fenster anders groß: neu umbrochen, das ist keine Bewegung
  useLayoutEffect(() => {
    const root = container.current
    if (!root || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => {
      last.current = measure(root)
    })
    ro.observe(root)
    return () => ro.disconnect()
  }, [container])

  // bewusst bei jedem Rendern: vergleicht die Lage vorher und nachher
  useLayoutEffect(() => {
    const root = container.current
    if (!root) return
    const before = last.current
    const places = measure(root)
    last.current = places
    if (!motionAllowed()) return
    for (const [id, now] of places) {
      const old = before.get(id)
      const moved = !!old && old.group !== now.group
      if (!old || (moved && placedRef.current === id)) {
        now.el.animate([{ opacity: 0, transform: 'scale(0.9)' }, {}], POP)
        if (moved) placedRef.current = null
        continue
      }
      // in derselben Gruppe zählt die Lage in der Gruppe (die Gruppe selbst springt mit)
      const dx = old.x - now.x - (moved ? 0 : old.groupAt.x - now.groupAt.x)
      const dy = old.y - now.y - (moved ? 0 : old.groupAt.y - now.groupAt.y)
      if (dx || dy) now.el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, {}], GLIDE)
    }
  })
}
