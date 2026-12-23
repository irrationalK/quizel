import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Question } from '../../core/quizSchema'
import { MathText } from '../../math/MathText'
import { QUESTION_LOGIC } from '../../questions/logicRegistry'
import styles from './Editor.module.css'
import { snippet } from './summaries'

export type Selection = 'quiz' | number

function Row({
  q,
  index,
  count,
  selected,
  errorCount,
  onSelect,
  onMove,
}: {
  q: Question
  index: number
  count: number
  selected: boolean
  errorCount: number
  onSelect(): void
  onMove(to: number): void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: q.id,
  })
  const label = QUESTION_LOGIC[q.type]?.label ?? q.type
  return (
    <li
      ref={setNodeRef}
      className={[styles.qItem, selected && styles.qSelected, isDragging && styles.qDragging]
        .filter(Boolean)
        .join(' ')}
      style={{ transform: CSS.Translate.toString(transform), transition }}
    >
      <span
        className={styles.handle}
        aria-label={`Frage ${index + 1} verschieben`}
        {...attributes}
        {...listeners}
      >
        {index + 1}
      </span>
      <button
        type="button"
        className={styles.qSelect}
        aria-current={selected ? 'true' : undefined}
        onClick={onSelect}
      >
        <span className={styles.qType}>
          {label}
          {errorCount > 0 && (
            <span className={styles.qError} title={`${errorCount} Problem(e)`}>
              ✗ {errorCount}
            </span>
          )}
        </span>
        <MathText text={snippet(q)} className={styles.qText} />
      </button>
      <span className={styles.qArrows}>
        <button
          type="button"
          aria-label={`Frage ${index + 1} nach oben`}
          disabled={index === 0}
          onClick={() => onMove(index - 1)}
        >
          ↑
        </button>
        <button
          type="button"
          aria-label={`Frage ${index + 1} nach unten`}
          disabled={index === count - 1}
          onClick={() => onMove(index + 1)}
        >
          ↓
        </button>
      </span>
    </li>
  )
}

export function QuestionList({
  questions,
  errors,
  quizErrors,
  selected,
  onSelect,
  onMove,
  onAdd,
}: {
  questions: readonly Question[]
  errors: readonly (readonly string[])[]
  quizErrors: number
  selected: Selection
  onSelect(s: Selection): void
  onMove(from: number, to: number): void
  onAdd(): void
}) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  function onDragEnd(e: DragEndEvent) {
    if (!e.over || e.active.id === e.over.id) return
    const from = questions.findIndex((q) => q.id === e.active.id)
    const to = questions.findIndex((q) => q.id === e.over!.id)
    if (from >= 0 && to >= 0) onMove(from, to)
  }
  return (
    <nav className={styles.sidebar} aria-label="Fragen">
      <button
        type="button"
        className={`${styles.quizButton} ${selected === 'quiz' ? styles.qSelected : ''}`}
        aria-current={selected === 'quiz' ? 'true' : undefined}
        onClick={() => onSelect('quiz')}
      >
        Titel & Einstellungen
        {quizErrors > 0 && <span className={styles.qError}>✗ {quizErrors}</span>}
      </button>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={questions.map((q) => q.id)} strategy={verticalListSortingStrategy}>
          <ol className={styles.qList}>
            {questions.map((q, i) => (
              <Row
                key={q.id}
                q={q}
                index={i}
                count={questions.length}
                selected={selected === i}
                errorCount={errors[i]?.length ?? 0}
                onSelect={() => onSelect(i)}
                onMove={(to) => onMove(i, to)}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
      <button type="button" className={styles.addQuestion} onClick={onAdd}>
        + Frage hinzufügen
      </button>
    </nav>
  )
}
