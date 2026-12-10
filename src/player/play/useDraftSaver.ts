import { useCallback, useEffect, useRef, useState } from 'react'
import type { GameRow, PlayerBackend } from '../../core/backend'
import { parseServerTimestamp } from '../../core/clock'

/** so lange nach der letzten Änderung wird der Stand gespeichert */
export const DRAFT_DEBOUNCE_MS = 800
/** so kurz vor dem Zeitende wird ein offener Stand sofort gespeichert */
const FLUSH_BEFORE_END_MS = 400

export type DraftSaver = {
  /** gespeicherter Entwurf zur laufenden Frage (Neuladen); undefined = wird noch geladen, null = keiner */
  restored: unknown
  /** neuen Stand melden (gespeichert nach kurzer Pause bzw. sofort mit `now`) */
  save(payload: unknown, now?: boolean): void
  /** offenen Stand verwerfen (nach dem Abschicken) */
  cancel(): void
}

/**
 * Letzter Stand wird gewertet: Angefangene, nicht abgeschickte Antworten laufend als Entwurf
 * speichern. Der Host übernimmt sie beim Schließen der Frage. Gespeichert wird nach einer
 * kurzen Pause, sofort kurz vor dem Zeitende und beim Verlassen bzw. Sperren des Bildschirms.
 * `active` = Frage läuft und es ist noch nichts abgeschickt.
 */
export function useDraftSaver(
  backend: PlayerBackend,
  game: GameRow | null,
  active: boolean,
  offsetMs: number,
): DraftSaver {
  const key = active && game ? `${game.id}:${game.currentIndex}:${game.round}` : null
  const target = useRef<{ key: string; gameId: string; index: number; round: number } | null>(null)
  const pending = useRef<{ key: string; payload: unknown } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [restored, setRestored] = useState<{ key: string; payload: unknown } | null>(null)

  useEffect(() => {
    target.current =
      key && game ? { key, gameId: game.id, index: game.currentIndex, round: game.round } : null
  })

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const p = pending.current
    const t = target.current
    pending.current = null
    if (!p || !t || p.key !== t.key) return
    // Fehler (z. B. Zeit um, Frage geschlossen) sind hier ohne Bedeutung
    backend.saveDraft(t.gameId, t.index, t.round, p.payload).catch(() => undefined)
  }, [backend])

  const save = useCallback(
    (payload: unknown, now = false) => {
      const t = target.current
      if (!t) return
      pending.current = { key: t.key, payload }
      if (timer.current) clearTimeout(timer.current)
      if (now) flush()
      else timer.current = setTimeout(flush, DRAFT_DEBOUNCE_MS)
    },
    [flush],
  )

  const cancel = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    pending.current = null
  }, [])

  // Entwurf zur laufenden Frage laden (Neuladen mitten in der Frage)
  useEffect(() => {
    if (!key || !game) return
    let alive = true
    const done = (payload: unknown) => alive && setRestored({ key, payload: payload ?? null })
    backend.getMyDraft(game.id, game.currentIndex, game.round).then(done, () => done(null))
    // nicht ewig warten, falls der Server gerade nicht antwortet
    const fallback = setTimeout(() => done(null), 1500)
    return () => {
      alive = false
      clearTimeout(fallback)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nur je Frage/Runde
  }, [key, backend])

  // kurz vor dem Zeitende sofort speichern
  const endsAt = active && game?.phaseEndsAt ? parseServerTimestamp(game.phaseEndsAt) : null
  useEffect(() => {
    if (endsAt === null) return
    const wait = endsAt - (Date.now() + offsetMs) - FLUSH_BEFORE_END_MS
    const t = setTimeout(flush, Math.max(0, wait))
    return () => clearTimeout(t)
  }, [endsAt, offsetMs, flush])

  // Bildschirm sperren bzw. Seite verlassen: sofort speichern
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', flush)
    }
  }, [flush])

  return {
    // ohne laufende Frage (z. B. Infofolie) gibt es nichts zu laden
    restored: !key ? null : restored?.key === key ? restored.payload : undefined,
    save,
    cancel,
  }
}
