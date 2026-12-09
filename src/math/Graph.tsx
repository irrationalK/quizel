import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { GraphSpec } from '../core/types'
import styles from './Graph.module.css'
import {
  describeGraph,
  drawGraph,
  graphAspect,
  loadJxg,
  type GraphVariant,
  type Jxg,
  type JxgBoard,
} from './graphBoard'

/**
 * Funktionsgraph nach CLAUDE.md 7.2, gezeichnet mit JSXGraph (wird erst bei Bedarf geladen).
 * `interactive` erlaubt Antippen (für `pin`); sonst ist der Graph reine Anzeige.
 */
export function Graph({
  spec,
  variant = 'device',
  className,
  label,
  onBoard,
  children,
}: {
  spec: GraphSpec
  variant?: GraphVariant
  className?: string
  /** Text für Screenreader, sonst automatisch aus der Spezifikation */
  label?: string
  /** Wird nach dem Zeichnen aufgerufen, z. B. um Pins zu setzen. Rückgabe: Aufräumfunktion. */
  onBoard?: (board: JxgBoard) => void | (() => void)
  /** Ebene über dem Graphen (z. B. Pins); deckt genau den Koordinatenbereich ab */
  children?: ReactNode
}) {
  const id = `graph-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  const frame = useRef<HTMLDivElement>(null)
  const key = JSON.stringify(spec)
  // Fehler gehört zur jeweiligen Spezifikation: neue Spezifikation → neuer Versuch
  const [failedKey, setFailedKey] = useState<string | null>(null)
  const failed = failedKey === key

  useEffect(() => {
    let cancelled = false
    let board: JxgBoard | null = null
    let jxg: Jxg | null = null
    let cleanup: void | (() => void)
    let observer: ResizeObserver | null = null

    loadJxg()
      .then((lib) => {
        if (cancelled || !frame.current) return
        jxg = lib
        const [x0, x1, y0, y1] = spec.viewport
        board = lib.JSXGraph.initBoard(id, {
          boundingbox: [x0, y1, x1, y0],
          keepAspectRatio: false,
          axis: false,
          grid: false,
          showNavigation: false,
          showCopyright: false,
          showInfobox: false,
          pan: { enabled: false },
          zoom: { enabled: false, wheel: false, pinch: false },
          browserPan: false,
          resize: { enabled: false },
          renderer: 'svg',
          defaultAxes: {},
        })
        drawGraph(board, spec, variant)
        cleanup = onBoard?.(board)
        if (typeof ResizeObserver !== 'undefined' && frame.current) {
          const el = frame.current
          observer = new ResizeObserver(() => {
            if (!board) return
            if (!el.clientWidth || !el.clientHeight) return
            board.resizeContainer(el.clientWidth, el.clientHeight, true)
            // War der Rahmen beim Anlegen noch 0 px groß, ist der Ausschnitt ungültig: neu setzen.
            board.setBoundingBox([x0, y1, x1, y0], false)
            board.update()
          })
          observer.observe(el)
        }
      })
      .catch(() => {
        if (!cancelled) setFailedKey(key)
      })

    return () => {
      cancelled = true
      observer?.disconnect()
      if (typeof cleanup === 'function') cleanup()
      if (board && jxg) jxg.JSXGraph.freeBoard(board)
    }
    // spec wird über `key` verglichen; onBoard soll keinen Neuaufbau auslösen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, key, variant])

  const aspect = graphAspect(spec.viewport)
  const classes = [styles.frame, variant === 'beamer' ? styles.beamer : '', className ?? '']
    .filter(Boolean)
    .join(' ')
  return (
    <div
      ref={frame}
      className={classes}
      style={{ '--aspect': aspect, aspectRatio: String(aspect) } as CSSProperties}
      role="img"
      aria-label={label ?? describeGraph(spec)}
    >
      <div id={id} className={styles.board} />
      {children}
      {failed && <p className={styles.fallback}>Der Graph konnte nicht gezeichnet werden.</p>}
    </div>
  )
}
