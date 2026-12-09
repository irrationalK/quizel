import { useId } from 'react'
import { Input } from '../../ui'
import styles from '../shared/editor/Editor.module.css'
import { AddButton, CorrectMark, FormSection, ItemControls } from '../shared/editor/fields'
import { movedIndex, moveItem, removeItem, replaceItem } from '../shared/editor/list'
import type { EditorFormProps } from '../types'
import type { FinderrorQuestion } from './schema'

const MAX = 12

export function FinderrorEditorForm({ question: q, onChange }: EditorFormProps<FinderrorQuestion>) {
  const group = useId()
  const lines = q.lines ?? []
  const set = (patch: Partial<FinderrorQuestion>) => onChange({ ...q, ...patch })
  const setLine = (i: number, patch: Partial<FinderrorQuestion['lines'][number]>) =>
    set({ lines: replaceItem(lines, i, { ...lines[i], ...patch }) })

  function remove(i: number) {
    const errorLine =
      q.errorLine === i ? Math.min(i, lines.length - 2) : q.errorLine - (q.errorLine > i ? 1 : 0)
    set({ lines: removeItem(lines, i), errorLine: Math.max(0, errorLine) })
  }

  return (
    <FormSection
      title="Rechnung Zeile für Zeile"
      hint="Markiere die erste fehlerhafte Zeile. Formeln mit $…$. Die Rückmeldung einer Zeile sehen SuS, die sie angetippt haben."
    >
      <ol className={styles.list}>
        {lines.map((l, i) => {
          const name = `Zeile ${i + 1}`
          const wrong = q.errorLine === i
          return (
            <li key={i} className={styles.item}>
              <div className={styles.itemHead}>
                <Input
                  label={name}
                  value={l.text}
                  onChange={(e) => setLine(i, { text: e.target.value })}
                />
                <CorrectMark
                  radio
                  name={group}
                  checked={wrong}
                  text={['Fehler?', '✓ Fehler hier']}
                  label={`${name} ist die fehlerhafte Zeile`}
                  onChange={(c) => c && set({ errorLine: i })}
                />
                <ItemControls
                  index={i}
                  count={lines.length}
                  name={name}
                  minCount={2}
                  onMove={(to) =>
                    set({
                      lines: moveItem(lines, i, to),
                      errorLine: movedIndex(q.errorLine, i, to),
                    })
                  }
                  onRemove={() => remove(i)}
                />
              </div>
              <Input
                label="Rückmeldung, wenn angetippt (optional)"
                hint={
                  wrong ? 'z. B. was hier genau falsch ist' : 'z. B. warum diese Zeile noch stimmt'
                }
                value={l.feedback ?? ''}
                onChange={(e) => setLine(i, { feedback: e.target.value || undefined })}
              />
            </li>
          )
        })}
      </ol>
      <AddButton
        disabled={lines.length >= MAX}
        onClick={() => set({ lines: [...lines, { text: '' }] })}
      >
        Zeile
      </AddButton>
    </FormSection>
  )
}
