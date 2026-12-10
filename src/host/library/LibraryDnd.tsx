import { useDraggable, useDroppable } from '@dnd-kit/core'
import type { ReactNode } from 'react'
import type { MoveItem } from './FolderDialogs'
import { FolderIcon } from './FolderIcon'
import styles from './Folders.module.css'

/** Daten eines Ablageziels: Ordner-ID, null = oberste Ebene */
export type DropData = { folderId: string | null }

const dropId = (folderId: string | null) => `drop:${folderId ?? 'root'}`

/** Quiz-Karte zum Ziehen (Maus: ab 5 px; Handy: kurz halten). Tastatur: „Verschieben …“ */
export function DraggableQuiz({ item, children }: { item: MoveItem; children: ReactNode }) {
  const { setNodeRef, listeners, isDragging } = useDraggable({ id: `quiz:${item.id}`, data: item })
  return (
    <div ref={setNodeRef} {...listeners} className={isDragging ? styles.dragging : undefined}>
      {children}
    </div>
  )
}

/** Ordner-Kachel: öffnen per Klick, ziehen, und Ablageziel für Quizze und Ordner */
export function FolderTile({
  item,
  meta,
  path,
  onOpen,
}: {
  item: MoveItem
  meta: string
  /** bei Suchtreffern: wo der Ordner liegt */
  path?: string
  onOpen(): void
}) {
  const drag = useDraggable({ id: `folder:${item.id}`, data: item })
  const drop = useDroppable({ id: dropId(item.id), data: { folderId: item.id } satisfies DropData })
  const classes = [
    styles.tile,
    drop.isOver && !drag.isDragging ? styles.over : '',
    drag.isDragging ? styles.dragging : '',
  ].join(' ')
  return (
    <div
      ref={(node) => {
        drag.setNodeRef(node)
        drop.setNodeRef(node)
      }}
      {...drag.listeners}
      className={classes}
    >
      <button type="button" className={styles.tileButton} onClick={onOpen}>
        <FolderIcon size={34} open={drop.isOver} />
        <span className={styles.tileText}>
          <strong>{item.name}</strong>
          <span className={styles.meta}>{path ? `in ${path} · ${meta}` : meta}</span>
        </span>
      </button>
    </div>
  )
}

/** Teil des Pfads oben – ebenfalls Ablageziel */
export function Crumb({
  folderId,
  label,
  current,
  onOpen,
}: {
  folderId: string | null
  label: string
  current: boolean
  onOpen(): void
}) {
  const drop = useDroppable({
    id: `crumb:${folderId ?? 'root'}`,
    data: { folderId } satisfies DropData,
  })
  return (
    <span ref={drop.setNodeRef} className={`${styles.crumb} ${drop.isOver ? styles.over : ''}`}>
      {current ? (
        <span aria-current="page">{label}</span>
      ) : (
        <button type="button" className={styles.crumbLink} onClick={onOpen}>
          {label}
        </button>
      )}
    </span>
  )
}
