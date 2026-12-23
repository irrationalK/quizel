import type { QuestionType } from '../../core/types'
import { QUESTION_LOGIC } from '../../questions/logicRegistry'
import { Modal } from '../../ui'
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
  return (
    <Modal title="Neue Frage" onClose={onClose} size="xl">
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
    </Modal>
  )
}
