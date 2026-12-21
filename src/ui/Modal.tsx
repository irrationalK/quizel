import { useEffect, useRef, type ReactNode } from 'react'
import styles from './Modal.module.css'

/** Fenster über der Seite (natives <dialog>, Escape und Klick daneben schließen) */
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
    // showModal fokussiert sonst das erste Element (✕); gewünschtes Ziel mit data-autofocus
    d?.querySelector<HTMLElement>('[data-autofocus]')?.focus()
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
