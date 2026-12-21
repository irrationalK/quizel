import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  canMoveFolder,
  checkFolderName,
  flattenTree,
  MAX_FOLDER_NAME,
  type FolderIndex,
} from '../../core/folders'
import { Button, Input } from '../../ui'
import { FolderIcon } from './FolderIcon'
import styles from './Folders.module.css'

export function Modal({
  title,
  onClose,
  children,
  wide = false,
}: {
  title: string
  onClose(): void
  children: ReactNode
  /** breiteres Fenster (z. B. drei Karten nebeneinander) */
  wide?: boolean
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current
    if (d && !d.open) d.showModal?.()
  }, [])
  return (
    <dialog
      ref={dialog}
      className={wide ? `${styles.dialog} ${styles.wide}` : styles.dialog}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && onClose()}
    >
      <div className={styles.dialogHead}>
        <h2>{title}</h2>
        <button type="button" className={styles.close} aria-label="Schließen" onClick={onClose}>
          ✕
        </button>
      </div>
      {children}
    </dialog>
  )
}

/** Neuer Ordner bzw. Umbenennen */
export function NameDialog({
  title,
  index,
  parentId,
  ownId,
  initial = '',
  submitLabel,
  onSubmit,
  onClose,
}: {
  title: string
  index: FolderIndex
  parentId: string | null
  ownId?: string
  initial?: string
  submitLabel: string
  onSubmit(name: string): Promise<void>
  onClose(): void
}) {
  const [name, setName] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit() {
    const check = checkFolderName(index, parentId, name, ownId)
    if (!check.ok) {
      setError(check.reason)
      return
    }
    setBusy(true)
    try {
      await onSubmit(name.trim())
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  return (
    <Modal title={title} onClose={onClose}>
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <Input
          label="Name"
          value={name}
          autoFocus
          maxLength={MAX_FOLDER_NAME}
          placeholder="z. B. EF oder Ganzrationale Funktionen"
          onChange={(e) => {
            setName(e.target.value)
            setError(null)
          }}
        />
        {error && (
          <p role="alert" className={styles.error}>
            {error}
          </p>
        )}
        <div className={styles.dialogActions}>
          <Button tone="paper" onClick={onClose}>
            Abbrechen
          </Button>
          <Button type="submit" disabled={busy}>
            {submitLabel}
          </Button>
        </div>
      </form>
    </Modal>
  )
}

export type MoveItem =
  | { kind: 'quiz'; id: string; name: string; folderId: string | null }
  | { kind: 'folder'; id: string; name: string; folderId: string | null }

/** Zielordner wählen (Baum) */
export function MoveDialog({
  item,
  index,
  onMove,
  onClose,
}: {
  item: MoveItem
  index: FolderIndex
  onMove(target: string | null): Promise<void>
  onClose(): void
}) {
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  function reason(target: string | null): string | null {
    if (item.kind === 'quiz') return target === item.folderId ? 'liegt schon hier' : null
    const check = canMoveFolder(index, item.id, target)
    if (check.ok) return null
    return target === item.folderId ? 'liegt schon hier' : check.reason
  }

  async function move(target: string | null) {
    setBusy(true)
    try {
      await onMove(target)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  const targets = [
    { id: null, name: 'Bibliothek (oberste Ebene)', level: 0 },
    ...flattenTree(index).map((t) => ({ id: t.folder.id, name: t.folder.name, level: t.level })),
  ]
  return (
    <Modal title={`„${item.name}“ verschieben nach …`} onClose={onClose}>
      <ul className={styles.tree}>
        {targets.map((t) => {
          const why = reason(t.id)
          return (
            <li key={t.id ?? 'root'} style={{ paddingLeft: `${t.level * 1.25}rem` }}>
              <button
                type="button"
                className={styles.treeItem}
                disabled={busy || why !== null}
                title={why ?? undefined}
                onClick={() => void move(t.id)}
              >
                <FolderIcon />
                <span>{t.name}</span>
                {why === 'liegt schon hier' && <span className={styles.here}>aktuell</span>}
              </button>
            </li>
          )
        })}
      </ul>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </Modal>
  )
}
