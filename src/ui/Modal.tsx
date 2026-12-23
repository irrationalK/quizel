import { useEffect, useRef, useState, type ReactNode } from 'react'
import styles from './Modal.module.css'
import { useSoftExit } from './motion'

/** Fenster über der Seite (natives <dialog>, Escape und Klick daneben schließen) */
export function Modal({
  title,
  onClose,
  children,
  size = 'md',
}: {
  title: string
  onClose(): void
  children: ReactNode
  /** lg: drei Karten nebeneinander, xl: große Auswahl */
  size?: 'md' | 'lg' | 'xl'
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useSoftExit(dialog)
  // wer das Fenster geöffnet hat, bekommt den Fokus beim Schließen zurück
  const [opener] = useState(() => document.activeElement)
  useEffect(() => {
    const d = dialog.current
    if (d && !d.open) d.showModal?.()
    // showModal fokussiert sonst das erste Element (✕); gewünschtes Ziel mit data-autofocus
    d?.querySelector<HTMLElement>('[data-autofocus]')?.focus()
    return () =>
      queueMicrotask(() => {
        const free = !document.activeElement || document.activeElement === document.body
        const closed = !d?.isConnected || d.classList.contains('leaving')
        if (closed && free && opener instanceof HTMLElement && opener.isConnected)
          opener.focus({ preventScroll: true })
      })
  }, [opener])
  return (
    <dialog
      ref={dialog}
      className={size === 'md' ? styles.dialog : `${styles.dialog} ${styles[size]}`}
      aria-label={title}
      // Escape: React schließt, damit das Fenster weich verschwindet
      onCancel={(e) => {
        if (e.target !== dialog.current) return
        e.preventDefault()
        onClose()
      }}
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
