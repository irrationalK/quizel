import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Content } from '../../core/types'
import { ContentView } from '../shared/ContentView'
import { rightLetter } from './letters'
import styles from './Match.module.css'

type Line = { key: string; x1: number; y1: number; x2: number; y2: number }

/**
 * Zwei Spalten mit Verbindungslinien. `rightOrder`: Anzeige-Reihenfolge rechts (öffentliche Indizes).
 * Ohne `onLeft`/`onRight` reine Anzeige (Auflösung am Handy).
 */
export function MatchBoard({
  left,
  right,
  rightOrder,
  pairs,
  selected = null,
  disabled = false,
  onLeft,
  onRight,
}: {
  left: Content[]
  right: Content[]
  rightOrder: number[]
  /** links → rechts (öffentlicher Index) */
  pairs: Map<number, number>
  selected?: { side: 'left' | 'right'; index: number } | null
  disabled?: boolean
  onLeft?(i: number): void
  onRight?(i: number): void
}) {
  const board = useRef<HTMLDivElement>(null)
  const leftRefs = useRef<(HTMLElement | null)[]>([])
  const rightRefs = useRef<(HTMLElement | null)[]>([])
  const [lines, setLines] = useState<Line[]>([])
  const pairKey = [...pairs].join(';')

  useLayoutEffect(() => {
    const el = board.current
    if (!el) return
    const measure = () => {
      const box = el.getBoundingClientRect()
      const next: Line[] = []
      for (const [l, r] of pairs) {
        const a = leftRefs.current[l]?.getBoundingClientRect()
        const b = rightRefs.current[r]?.getBoundingClientRect()
        if (!a || !b) continue
        next.push({
          key: `${l}-${r}`,
          x1: a.right - box.left,
          y1: a.top + a.height / 2 - box.top,
          x2: b.left - box.left,
          y2: b.top + b.height / 2 - box.top,
        })
      }
      setLines(next)
    }
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
    // pairs wird über pairKey verglichen
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pairKey])

  const interactive = !!onLeft
  const rightOf = new Map([...pairs].map(([l, r]) => [r, l]))
  const item = (
    side: 'left' | 'right',
    index: number,
    marker: string,
    content: Content,
    extra: ReactNode,
    onClick?: () => void,
  ) => {
    const isSelected = selected?.side === side && selected.index === index
    const isPaired = side === 'left' ? pairs.has(index) : rightOf.has(index)
    const className = [
      styles.item,
      !interactive && styles.static,
      isSelected && styles.selected,
      isPaired && !isSelected && styles.paired,
    ]
      .filter(Boolean)
      .join(' ')
    const body = (
      <>
        <span className={styles.marker} aria-hidden="true">
          {marker}
        </span>
        <ContentView content={content} />
        {extra}
      </>
    )
    const ref = (el: HTMLElement | null) => {
      ;(side === 'left' ? leftRefs : rightRefs).current[index] = el
    }
    return interactive ? (
      <button
        ref={ref}
        type="button"
        className={className}
        aria-pressed={isSelected}
        aria-label={`${side === 'left' ? 'Links' : 'Rechts'} ${marker}`}
        disabled={disabled}
        onClick={onClick}
      >
        {body}
      </button>
    ) : (
      <div ref={ref} className={className}>
        {body}
      </div>
    )
  }

  return (
    <div ref={board} className={styles.board}>
      <svg className={styles.lines} aria-hidden="true">
        {lines.map((l) => (
          <line key={l.key} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} />
        ))}
      </svg>
      <ol className={styles.column} aria-label="Linke Spalte">
        {left.map((c, i) => (
          <li key={i}>
            {item(
              'left',
              i,
              String(i + 1),
              c,
              pairs.has(i) ? (
                <span className={styles.assigned}>→ {rightLetter(pairs.get(i)!)}</span>
              ) : null,
              () => onLeft?.(i),
            )}
          </li>
        ))}
      </ol>
      <ol className={styles.column} aria-label="Rechte Spalte">
        {rightOrder.map((r) => (
          <li key={r}>{item('right', r, rightLetter(r), right[r], null, () => onRight?.(r))}</li>
        ))}
      </ol>
    </div>
  )
}
