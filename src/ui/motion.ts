import { useLayoutEffect, type RefObject } from 'react'

/** Darf sich etwas bewegen? Nein bei „Bewegung reduzieren“ (und ohne matchMedia, z. B. in Tests). */
export function motionAllowed(): boolean {
  return (
    typeof window !== 'undefined' &&
    !!window.matchMedia?.('(prefers-reduced-motion: no-preference)').matches
  )
}

/** Dauer des Ausblendens, passend zu `.leaving` in global.css */
const LEAVE_MS = 150

/**
 * Weiches Schließen: React entfernt das Element sofort; hier wird es für einen Moment
 * wieder an dieselbe Stelle gehängt (nicht bedienbar) und blendet aus (`.leaving`).
 * Nur für Elemente außerhalb des Seitenflusses (Fenster, Menü, Einblendung).
 */
export function useSoftExit(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current
    const parent = el?.parentElement
    return () => {
      if (!el || !parent || !motionAllowed()) return
      queueMicrotask(() => {
        // noch da (StrictMode) oder die ganze Seite ist weg: nichts ausblenden
        if (el.isConnected || !parent.isConnected) return
        el.classList.add('leaving')
        el.inert = true
        el.setAttribute('aria-hidden', 'true')
        el.removeAttribute('id')
        if (el instanceof HTMLDialogElement) el.setAttribute('open', '')
        parent.append(el)
        setTimeout(() => el.remove(), LEAVE_MS)
      })
    }
  }, [ref])
}
