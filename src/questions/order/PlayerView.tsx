import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useState } from 'react'
import { MathText } from '../../math/MathText'
import { Button } from '../../ui'
import type { PlayerViewProps } from '../types'
import { letterOf } from './letters'
import styles from './Order.module.css'
import type { OrderAnswer, OrderItem, OrderPublic } from './schema'
import { useDraft } from '../shared/useDraft'

function Row({
  item,
  letter,
  position,
  count,
  disabled,
  onMove,
}: {
  item: OrderItem
  letter: string
  position: number
  count: number
  disabled: boolean
  onMove(from: number, to: number): void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    disabled,
  })
  return (
    <li
      ref={setNodeRef}
      className={[styles.item, isDragging && styles.dragging].filter(Boolean).join(' ')}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <button
        type="button"
        className={styles.handle}
        aria-label={`${letter} verschieben`}
        disabled={disabled}
        {...attributes}
        {...listeners}
      >
        ⠿
      </button>
      <span className={styles.letter} aria-label={`Platz ${position + 1}`}>
        {letter}
      </span>
      <span className={styles.text}>
        <MathText text={item.text} />
      </span>
      <span className={styles.arrows}>
        <button
          type="button"
          className={styles.arrow}
          aria-label={`${letter} nach oben`}
          disabled={disabled || position === 0}
          onClick={() => onMove(position, position - 1)}
        >
          ↑
        </button>
        <button
          type="button"
          className={styles.arrow}
          aria-label={`${letter} nach unten`}
          disabled={disabled || position === count - 1}
          onClick={() => onMove(position, position + 1)}
        >
          ↓
        </button>
      </span>
    </li>
  )
}

export function OrderPlayerView({
  data,
  disabled,
  onSubmit,
  initialAnswer,
  submitLabel,
  onDraft,
}: PlayerViewProps<OrderPublic, OrderAnswer>) {
  // Startreihenfolge = gemischte öffentliche Reihenfolge (Buchstaben bleiben am Element);
  // Teamrunde: eigene Reihenfolge aus Runde 1, falls vollständig
  const [order, setOrder] = useState(() => {
    const ids = data.items.map((it) => it.id)
    const prev = initialAnswer?.order
    const valid = prev && prev.length === ids.length && ids.every((id) => prev.includes(id))
    return valid ? [...prev] : ids
  })
  const byId = new Map(data.items.map((it, i) => [it.id, { item: it, letter: letterOf(i) }]))
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  function move(from: number, to: number) {
    if (to < 0 || to >= order.length) return
    setOrder((o) => arrayMove(o, from, to))
  }

  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return
    const from = order.indexOf(String(e.active.id))
    const to = order.indexOf(String(e.over.id))
    move(from, to)
  }

  useDraft<OrderAnswer>({ order }, onDraft)
  return (
    <div className={styles.wrap}>
      <p className={styles.hint}>Ziehen oder Pfeile nutzen – oben steht der erste Schritt.</p>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={order} strategy={verticalListSortingStrategy}>
          <ol className={styles.list}>
            {order.map((id, i) => {
              const entry = byId.get(id)!
              return (
                <Row
                  key={id}
                  item={entry.item}
                  letter={entry.letter}
                  position={i}
                  count={order.length}
                  disabled={disabled}
                  onMove={move}
                />
              )
            })}
          </ol>
        </SortableContext>
      </DndContext>
      <Button size="lg" block disabled={disabled} onClick={() => onSubmit({ order })}>
        {submitLabel ?? 'Abgeben'}
      </Button>
    </div>
  )
}
