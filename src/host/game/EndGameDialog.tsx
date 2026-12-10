import { useEffect, useRef } from 'react'
import { Button } from '../../ui'
import styles from './PlayerManager.module.css'

/** Rückfrage vor „Quiz beenden“ (vorzeitig): Ja / Abbrechen */
export function EndGameDialog({
  running,
  onConfirm,
  onClose,
}: {
  /** läuft gerade eine Frage (sie zählt dann nicht)? */
  running: boolean
  onConfirm(): void
  onClose(): void
}) {
  const dialogRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    dialogRef.current?.focus()
    const el = dialogRef.current
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      // Leertaste/F sollen hier nicht das Spiel steuern
      e.stopPropagation()
    }
    el?.addEventListener('keydown', onKey)
    return () => el?.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="end-game-title"
        tabIndex={-1}
        className={`${styles.dialog} ${styles.small}`}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="end-game-title" className={styles.title}>
          Quiz wirklich beenden?
        </h2>
        <p className={styles.text}>
          {running
            ? 'Die laufende Frage und alle weiteren Fragen werden nicht gewertet. '
            : 'Die weiteren Fragen werden nicht gespielt. '}
          Alle sehen danach ihre Zusammenfassung.
        </p>
        <div className={styles.actions}>
          <Button tone="paper" onClick={onClose}>
            Abbrechen
          </Button>
          <Button tone="red-soft" onClick={onConfirm}>
            Ja, beenden
          </Button>
        </div>
      </div>
    </div>
  )
}
