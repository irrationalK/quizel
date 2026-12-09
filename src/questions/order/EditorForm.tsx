import { Input, Toggle } from '../../ui'
import styles from '../shared/editor/Editor.module.css'
import { AddButton, FormSection, ItemControls } from '../shared/editor/fields'
import { nextId } from '../shared/editor/ids'
import { moveItem, removeItem, replaceItem } from '../shared/editor/list'
import type { EditorFormProps } from '../types'
import type { OrderQuestion } from './schema'

const MAX = 8

export function OrderEditorForm({ question: q, onChange }: EditorFormProps<OrderQuestion>) {
  const items = q.items ?? []
  const set = (patch: Partial<OrderQuestion>) => onChange({ ...q, ...patch })
  return (
    <>
      <Toggle
        label="Teilpunkte"
        hint="Anteil der Elemente an der richtigen Stelle. Sonst alles oder nichts."
        checked={!!q.partial}
        onChange={(partial) => set({ partial: partial || undefined })}
      />
      <FormSection
        title="Elemente in richtiger Reihenfolge"
        hint="Am Handy erscheinen sie gemischt. Formeln mit $…$."
      >
        <ol className={styles.list}>
          {items.map((it, i) => {
            const name = `Schritt ${i + 1}`
            return (
              <li key={it.id} className={styles.item}>
                <div className={styles.itemHead}>
                  <Input
                    label={name}
                    value={it.text}
                    onChange={(e) =>
                      set({ items: replaceItem(items, i, { ...it, text: e.target.value }) })
                    }
                  />
                  <ItemControls
                    index={i}
                    count={items.length}
                    name={name}
                    minCount={2}
                    onMove={(to) => set({ items: moveItem(items, i, to) })}
                    onRemove={() => set({ items: removeItem(items, i) })}
                  />
                </div>
              </li>
            )
          })}
        </ol>
        <AddButton
          disabled={items.length >= MAX}
          onClick={() => set({ items: [...items, { id: nextId(items, 's'), text: '' }] })}
        >
          Element
        </AddButton>
      </FormSection>
    </>
  )
}
