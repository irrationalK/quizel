import { answerStyle, Input, Toggle } from '../../ui'
import styles from '../shared/editor/Editor.module.css'
import { AddButton, FormSection, ItemControls } from '../shared/editor/fields'
import { moveItem, removeItem, replaceItem } from '../shared/editor/list'
import { nextId } from '../shared/editor/ids'
import type { EditorFormProps } from '../types'
import type { PollQuestion } from './schema'

const MAX = 6

export function PollEditorForm({ question: q, onChange }: EditorFormProps<PollQuestion>) {
  const options = q.options ?? []
  const set = (patch: Partial<PollQuestion>) => onChange({ ...q, ...patch })
  return (
    <>
      <Toggle
        label="Mehrfachauswahl"
        hint="SuS dürfen mehrere Optionen wählen."
        checked={!!q.multi}
        onChange={(multi) => set({ multi: multi || undefined })}
      />
      <FormSection
        title="Optionen"
        hint="Keine richtige Antwort, keine Punkte – nur die Verteilung."
      >
        <ol className={styles.list}>
          {options.map((o, i) => {
            const name = `Option ${answerStyle(i).letter}`
            return (
              <li key={o.id} className={styles.item}>
                <div className={styles.itemHead}>
                  <Input
                    label={name}
                    value={o.text}
                    onChange={(e) =>
                      set({ options: replaceItem(options, i, { ...o, text: e.target.value }) })
                    }
                  />
                  <ItemControls
                    index={i}
                    count={options.length}
                    name={name}
                    minCount={2}
                    onMove={(to) => set({ options: moveItem(options, i, to) })}
                    onRemove={() => set({ options: removeItem(options, i) })}
                  />
                </div>
              </li>
            )
          })}
        </ol>
        <AddButton
          disabled={options.length >= MAX}
          onClick={() => set({ options: [...options, { id: nextId(options), text: '' }] })}
        >
          Option
        </AddButton>
      </FormSection>
    </>
  )
}
