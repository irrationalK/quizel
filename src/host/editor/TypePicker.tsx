import { useEffect, useRef } from 'react'
import type { QuestionType } from '../../core/types'
import { QUESTION_LOGIC } from '../../questions/logicRegistry'
import styles from './Editor.module.css'

/** Reihenfolge in der Auswahl: häufige Typen zuerst */
const ORDER: QuestionType[] = [
  'mc',
  'truefalse',
  'number',
  'pin',
  'order',
  'match',
  'categorize',
  'slider',
  'finderror',
  'poll',
  'slide',
]

export function TypePicker({
  onPick,
  onClose,
}: {
  onPick(type: QuestionType): void
  onClose(): void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = dialog.current
    if (d && !d.open) d.showModal?.()
  }, [])
  return (
    <dialog
      ref={dialog}
      className={styles.picker}
      aria-labelledby="type-picker-title"
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && onClose()}
    >
      <div className={styles.pickerHead}>
        <h2 id="type-picker-title">Neue Frage</h2>
        <button type="button" className={styles.close} aria-label="Schließen" onClick={onClose}>
          ✕
        </button>
      </div>
      <ul className={styles.pickerGrid}>
        {ORDER.map((type) => {
          const logic = QUESTION_LOGIC[type]
          if (!logic) return null
          return (
            <li key={type}>
              <button type="button" className={styles.pickerItem} onClick={() => onPick(type)}>
                <strong>{logic.label}</strong>
                <span>{logic.description}</span>
              </button>
            </li>
          )
        })}
      </ul>
    </dialog>
  )
}
