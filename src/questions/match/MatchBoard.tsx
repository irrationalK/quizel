import {
  DndContext,
  DragOverlay,
  useDraggable,
  useDroppable,
  type DragEndEvent,
} from '@dnd-kit/core'
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { Content } from '../../core/types'
import { ContentView } from '../shared/ContentView'
import { useTapOrDragSensors } from '../shared/dragSensors'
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
  onConnect,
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
  /** Verbindung per Drag & Drop (links → rechts, öffentlicher Index) */
  onConnect?(left: number, right: number): void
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
  const [dragging, setDragging] = useState<DragId | null>(null)
  const sensors = useTapOrDragSensors()

  const item = (side: Side, index: number, marker: string, content: Content, extra: ReactNode) => {
    const isSelected = selected?.side === side && selected.index === index
    const isPaired = side === 'left' ? pairs.has(index) : rightOf.has(index)
    return (
      <MatchItem
        side={side}
        index={index}
        marker={marker}
        content={content}
        extra={extra}
        interactive={interactive}
        disabled={disabled}
        selected={isSelected}
        paired={isPaired}
        dragging={dragging}
        register={(el) => {
          ;(side === 'left' ? leftRefs : rightRefs).current[index] = el
        }}
        onClick={() => (side === 'left' ? onLeft?.(index) : onRight?.(index))}
      />
    )
  }

  function onDragEnd(e: DragEndEvent) {
    setDragging(null)
    const from = e.active.data.current as DragId | undefined
    const to = e.over?.data.current as DragId | undefined
    if (!from || !to || from.side === to.side) return
    const [l, r] = from.side === 'left' ? [from.index, to.index] : [to.index, from.index]
    onConnect?.(l, r)
  }

  const boardView = (
    <div ref={board} className={styles.board}>
      <svg className={styles.lines} aria-hidden="true">
        {lines.map((l) => (
          <line key={l.key} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} />
        ))}
      </svg>
      <ol className={styles.column} aria-label="Linke Spalte">
        {left.map((c, i) => (
          <li key={i} className={styles.cell} style={{ gridColumn: 1, gridRow: i + 1 }}>
            {item(
              'left',
              i,
              String(i + 1),
              c,
              pairs.has(i) ? (
                <span className={styles.assigned}>→ {rightLetter(pairs.get(i)!)}</span>
              ) : null,
            )}
          </li>
        ))}
      </ol>
      <ol className={styles.column} aria-label="Rechte Spalte">
        {rightOrder.map((r, row) => (
          <li key={r} className={styles.cell} style={{ gridColumn: 2, gridRow: row + 1 }}>
            {item('right', r, rightLetter(r), right[r], null)}
          </li>
        ))}
      </ol>
    </div>
  )
  if (!interactive) return boardView
  const active = dragging
  return (
    <DndContext
      sensors={sensors}
      onDragStart={(e) => setDragging((e.active.data.current as DragId) ?? null)}
      onDragCancel={() => setDragging(null)}
      onDragEnd={onDragEnd}
    >
      {boardView}
      <DragOverlay dropAnimation={null}>
        {active && (
          <div className={`${styles.item} ${styles.overlay}`}>
            <span className={styles.marker}>
              {active.side === 'left' ? String(active.index + 1) : rightLetter(active.index)}
            </span>
            <ContentView content={(active.side === 'left' ? left : right)[active.index]} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}

type Side = 'left' | 'right'
type DragId = { side: Side; index: number }

/** Eine Karte: antippen, ziehen (auf die andere Seite) und Ziel zum Ablegen. */
function MatchItem({
  side,
  index,
  marker,
  content,
  extra,
  interactive,
  disabled,
  selected,
  paired,
  dragging,
  register,
  onClick,
}: {
  side: Side
  index: number
  marker: string
  content: Content
  extra: ReactNode
  interactive: boolean
  disabled: boolean
  selected: boolean
  paired: boolean
  dragging: DragId | null
  register(el: HTMLElement | null): void
  onClick(): void
}) {
  const id = `${side}-${index}`
  const data: DragId = { side, index }
  const drag = useDraggable({ id, data, disabled: !interactive || disabled })
  // Ablegen nur auf der jeweils anderen Seite
  const drop = useDroppable({
    id,
    data,
    disabled: !interactive || disabled || !dragging || dragging.side === side,
  })
  const className = [
    styles.item,
    !interactive && styles.static,
    selected && styles.selected,
    paired && !selected && styles.paired,
    drag.isDragging && styles.dragSource,
    drop.isOver && styles.dropTarget,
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
    register(el)
    drag.setNodeRef(el)
    drop.setNodeRef(el)
  }
  if (!interactive) {
    return (
      <div ref={ref} className={className}>
        {body}
      </div>
    )
  }
  // role/tabIndex von dnd-kit nicht übernehmen: es bleibt ein normaler Button
  return (
    <button
      ref={ref}
      type="button"
      className={className}
      aria-pressed={selected}
      aria-label={`${side === 'left' ? 'Links' : 'Rechts'} ${marker}`}
      disabled={disabled}
      onClick={onClick}
      {...drag.listeners}
    >
      {body}
    </button>
  )
}
