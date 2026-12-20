import { useId } from 'react'
import type { CourseList } from '../../core/courses'
import { Input, TextArea, Toggle } from '../../ui'
import setup from '../setup/Setup.module.css'
import styles from './Kruemel.module.css'

/** Felder einer Hausaufgabe (Aufgeben und Bearbeiten), Zeiten als datetime-local in Ortszeit. */
export type AssignmentFormValue = {
  courseId: string | null
  title: string
  note: string
  release: string
  due: string
  shuffle: boolean
}

/** gesperrte Felder beim Bearbeiten (mit Begründung als Hinweis) */
export type AssignmentFormLocks = {
  course?: string
  release?: string
  shuffle?: string
}

export function AssignmentForm({
  courses,
  value,
  onChange,
  locks = {},
}: {
  courses: readonly CourseList[]
  value: AssignmentFormValue
  onChange(patch: Partial<AssignmentFormValue>): void
  locks?: AssignmentFormLocks
}) {
  const hintId = useId()
  return (
    <>
      <label className={setup.selectField}>
        <span className={setup.selectLabel}>Kursliste</span>
        <select
          className={[setup.select, locks.course && styles.locked].filter(Boolean).join(' ')}
          value={value.courseId ?? ''}
          disabled={Boolean(locks.course)}
          aria-describedby={locks.course ? hintId : undefined}
          onChange={(e) => onChange({ courseId: e.target.value })}
        >
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.members.length})
            </option>
          ))}
        </select>
      </label>
      {locks.course && (
        <span id={hintId} className={styles.fieldHint}>
          {locks.course}
        </span>
      )}
      <Input
        label="Titel"
        maxLength={200}
        value={value.title}
        onChange={(e) => onChange({ title: e.target.value })}
      />
      <Input
        label="Freigabe"
        type="datetime-local"
        hint={locks.release ?? 'Ab dann sehen die Kinder die Hausaufgabe.'}
        disabled={Boolean(locks.release)}
        value={value.release}
        onChange={(e) => onChange({ release: e.target.value })}
      />
      <Input
        label="Abgabefrist"
        type="datetime-local"
        hint="Danach kann weiter bearbeitet werden, die Abgabe gilt dann als „verspätet“."
        value={value.due}
        onChange={(e) => onChange({ due: e.target.value })}
      />
      <TextArea
        label="Hinweis an die Kinder (freiwillig)"
        rows={3}
        maxLength={1000}
        value={value.note}
        onChange={(e) => onChange({ note: e.target.value })}
      />
      <Toggle
        label="Antworten pro Gerät mischen"
        hint={locks.shuffle}
        disabled={Boolean(locks.shuffle)}
        checked={value.shuffle}
        onChange={(shuffle) => onChange({ shuffle })}
      />
    </>
  )
}
