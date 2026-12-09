import { Input, Segmented } from '../../ui'
import { ContentFields } from '../shared/editor/ContentFields'
import styles from '../shared/editor/Editor.module.css'
import { AddButton, FormSection, ItemControls } from '../shared/editor/fields'
import { nextId } from '../shared/editor/ids'
import { moveItem, removeItem, replaceItem } from '../shared/editor/list'
import type { EditorFormProps } from '../types'
import type { CategorizeQuestion } from './schema'

const MAX_CATEGORIES = 4
const MAX_ITEMS = 8

export function CategorizeEditorForm({
  question: q,
  onChange,
}: EditorFormProps<CategorizeQuestion>) {
  const categories = q.categories ?? []
  const items = q.items ?? []
  const set = (patch: Partial<CategorizeQuestion>) => onChange({ ...q, ...patch })

  function removeCategory(i: number) {
    const rest = removeItem(categories, i)
    const gone = categories[i].id
    // Elemente der gelöschten Kategorie wandern in die erste verbleibende
    set({
      categories: rest,
      items: items.map((it) => (it.category === gone ? { ...it, category: rest[0].id } : it)),
    })
  }

  return (
    <>
      <FormSection title="Kategorien" hint="2 bis 4, z. B. „achsensymmetrisch“.">
        <ol className={styles.list}>
          {categories.map((c, i) => {
            const name = `Kategorie ${i + 1}`
            return (
              <li key={c.id} className={styles.item}>
                <div className={styles.itemHead}>
                  <Input
                    label={name}
                    value={c.label}
                    onChange={(e) =>
                      set({
                        categories: replaceItem(categories, i, { ...c, label: e.target.value }),
                      })
                    }
                  />
                  <ItemControls
                    index={i}
                    count={categories.length}
                    name={name}
                    minCount={2}
                    onMove={(to) => set({ categories: moveItem(categories, i, to) })}
                    onRemove={() => removeCategory(i)}
                  />
                </div>
              </li>
            )
          })}
        </ol>
        <AddButton
          disabled={categories.length >= MAX_CATEGORIES}
          onClick={() =>
            set({ categories: [...categories, { id: nextId(categories, 'k'), label: '' }] })
          }
        >
          Kategorie
        </AddButton>
      </FormSection>

      <FormSection
        title="Elemente"
        hint="3 bis 8. Text mit $…$ und/oder Graph; darunter die richtige Kategorie wählen."
      >
        <ol className={styles.list}>
          {items.map((it, i) => {
            const name = `Element ${i + 1}`
            return (
              <li key={it.id} className={styles.item}>
                <div className={styles.itemHead}>
                  <h4 className={styles.itemTitle}>{name}</h4>
                  <ItemControls
                    index={i}
                    count={items.length}
                    name={name}
                    minCount={3}
                    onMove={(to) => set({ items: moveItem(items, i, to) })}
                    onRemove={() => set({ items: removeItem(items, i) })}
                  />
                </div>
                <ContentFields
                  label={`Inhalt ${name}`}
                  value={it.content}
                  onChange={(content) => set({ items: replaceItem(items, i, { ...it, content }) })}
                />
                <Segmented
                  label="gehört zu"
                  value={it.category}
                  options={categories.map((c, j) => ({
                    value: c.id,
                    label: c.label || `Kategorie ${j + 1}`,
                  }))}
                  onChange={(category) =>
                    set({ items: replaceItem(items, i, { ...it, category }) })
                  }
                />
              </li>
            )
          })}
        </ol>
        <AddButton
          disabled={items.length >= MAX_ITEMS}
          onClick={() =>
            set({
              items: [
                ...items,
                {
                  id: nextId(items, 'e'),
                  content: { text: '' },
                  category: categories[0]?.id ?? '',
                },
              ],
            })
          }
        >
          Element
        </AddButton>
      </FormSection>
    </>
  )
}
