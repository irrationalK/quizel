import {
  DndContext,
  DragOverlay,
  useDraggable,
  useDroppable,
  type DragEndEvent,
} from '@dnd-kit/core'
import { useMemo, useState, type ReactNode } from 'react'
import type { Content } from '../../core/types'
import { Button } from '../../ui'
import { contentLabel } from '../shared/content'
import { ContentView } from '../shared/ContentView'
import { useTapOrDragSensors } from '../shared/dragSensors'
import { seededShuffle } from '../shared/shuffle'
import type { PlayerViewProps } from '../types'
import styles from './Categorize.module.css'
import type { CategorizeAnswer, CategorizePublic } from './schema'
import { useDraft } from '../shared/useDraft'

const POOL = 'pool'
const CAT = 'cat:'

/** Handy: Element antippen, dann Kategorie antippen – oder Element auf eine Kategorie ziehen. */
export function CategorizePlayerView({
  data,
  shuffleSeed,
  disabled,
  onSubmit,
  initialAnswer,
  submitLabel,
  onDraft,
}: PlayerViewProps<CategorizePublic, CategorizeAnswer>) {
  // Teamrunde: eigene Zuordnung aus Runde 1 (nur bekannte Elemente/Kategorien)
  const [assignment, setAssignment] = useState<Record<string, string>>(() => {
    const items = new Set(data.items.map((i) => i.id))
    const cats = new Set(data.categories.map((c) => c.id))
    return Object.fromEntries(
      Object.entries(initialAnswer?.assignment ?? {}).filter(
        ([item, cat]) => items.has(item) && cats.has(cat),
      ),
    )
  })
  const [selected, setSelected] = useState<string | null>(null)
  const [dragging, setDragging] = useState<string | null>(null)
  const sensors = useTapOrDragSensors()
  const items = useMemo(() => seededShuffle(data.items, shuffleSeed), [data.items, shuffleSeed])
  const pool = items.filter((i) => !assignment[i.id])
  const done = Object.keys(assignment).length

  function assign(itemId: string, categoryId: string | null) {
    setAssignment((a) => {
      const next = { ...a }
      if (categoryId) next[itemId] = categoryId
      else delete next[itemId]
      return next
    })
    setSelected(null)
  }

  function put(categoryId: string | null) {
    if (selected) assign(selected, categoryId)
  }

  function onDragEnd(e: DragEndEvent) {
    setDragging(null)
    const target = e.over?.id
    if (target === undefined) return
    const id = String(target)
    assign(String(e.active.id), id.startsWith(CAT) ? id.slice(CAT.length) : null)
  }

  const itemButton = (i: (typeof items)[number]) => (
    <li key={i.id}>
      <DraggableItem
        id={i.id}
        content={i.content}
        selected={selected === i.id}
        disabled={disabled}
        onClick={() => setSelected(selected === i.id ? null : i.id)}
      />
    </li>
  )

  const draggedContent = dragging ? items.find((i) => i.id === dragging)?.content : undefined
  // Beim Ziehen eines einsortierten Elements: Ablagefläche „zurücklegen“ anbieten
  const showPoolZone = pool.length > 0 || (dragging !== null && !!assignment[dragging])

  useDraft<CategorizeAnswer>(Object.keys(assignment).length > 0 ? { assignment } : null, onDraft)
  return (
    <DndContext
      sensors={sensors}
      onDragStart={(e) => {
        setSelected(null)
        setDragging(String(e.active.id))
      }}
      onDragCancel={() => setDragging(null)}
      onDragEnd={onDragEnd}
    >
      <p className={styles.hint}>
        {selected
          ? 'Tippe jetzt auf die passende Kategorie.'
          : 'Tippe ein Element an, dann eine Kategorie – oder halte es und ziehe es hinein.'}
      </p>
      {showPoolZone && (
        <DropZone id={POOL} className={styles.poolZone} active={dragging !== null}>
          {pool.length > 0 ? (
            <ul className={styles.pool}>{pool.map(itemButton)}</ul>
          ) : (
            <p className={styles.empty}>Hier ablegen zum Zurücklegen</p>
          )}
        </DropZone>
      )}
      <div className={styles.buckets}>
        {data.categories.map((c) => {
          const inside = items.filter((i) => assignment[i.id] === c.id)
          return (
            <DropZone
              key={c.id}
              id={CAT + c.id}
              className={styles.bucket}
              active={dragging !== null}
            >
              <button
                type="button"
                className={`${styles.bucketButton} ${selected ? styles.target : ''}`}
                disabled={disabled || !selected}
                onClick={() => put(c.id)}
              >
                {c.label}
                <span>{inside.length}</span>
              </button>
              {inside.length > 0 ? (
                <ul className={styles.bucketItems}>{inside.map(itemButton)}</ul>
              ) : (
                <p className={styles.empty}>noch leer</p>
              )}
            </DropZone>
          )
        })}
        {selected && assignment[selected] && (
          <Button tone="paper" onClick={() => put(null)} disabled={disabled}>
            Zurücklegen
          </Button>
        )}
      </div>
      <Button
        size="lg"
        block
        className={styles.submit}
        disabled={disabled || done === 0}
        onClick={() => onSubmit({ assignment })}
      >
        {submitLabel ?? 'Abgeben'} ({done}/{data.items.length})
      </Button>
      <DragOverlay dropAnimation={null}>
        {draggedContent && (
          <div className={`${styles.item} ${styles.overlay}`}>
            <ContentView content={draggedContent} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}

function DraggableItem({
  id,
  content,
  selected,
  disabled,
  onClick,
}: {
  id: string
  content: Content
  selected: boolean
  disabled: boolean
  onClick(): void
}) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id, disabled })
  return (
    <button
      ref={setNodeRef}
      type="button"
      className={[styles.item, selected && styles.selected, isDragging && styles.dragSource]
        .filter(Boolean)
        .join(' ')}
      aria-pressed={selected}
      aria-label={contentLabel(content)}
      disabled={disabled}
      onClick={onClick}
      {...listeners}
    >
      <ContentView content={content} />
    </button>
  )
}

function DropZone({
  id,
  className,
  active,
  children,
}: {
  id: string
  className: string
  active: boolean
  children: ReactNode
}) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled: !active })
  return (
    <section ref={setNodeRef} className={`${className} ${isOver ? styles.dropTarget : ''}`}>
      {children}
    </section>
  )
}
