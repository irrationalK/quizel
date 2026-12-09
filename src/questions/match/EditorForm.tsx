import { Toggle } from '../../ui'
import { ContentFields } from '../shared/editor/ContentFields'
import styles from '../shared/editor/Editor.module.css'
import { AddButton, FormSection, ItemControls } from '../shared/editor/fields'
import { moveItem, removeItem, replaceItem } from '../shared/editor/list'
import type { EditorFormProps } from '../types'
import type { MatchQuestion } from './schema'

const MAX = 6

export function MatchEditorForm({ question: q, onChange }: EditorFormProps<MatchQuestion>) {
  const pairs = q.pairs ?? []
  const set = (patch: Partial<MatchQuestion>) => onChange({ ...q, ...patch })
  return (
    <>
      <Toggle
        label="Teilpunkte"
        hint="Anteil richtiger Paare. Sonst alles oder nichts."
        checked={!!q.partial}
        onChange={(partial) => set({ partial: partial || undefined })}
      />
      <FormSection
        title="Paare"
        hint="Jeweils links und rechts, was zusammengehört. Am Handy wird die rechte Seite gemischt. Text mit $…$ und/oder Graph."
      >
        <ol className={styles.list}>
          {pairs.map((p, i) => {
            const name = `Paar ${i + 1}`
            return (
              <li key={i} className={styles.item}>
                <div className={styles.itemHead}>
                  <h4 className={styles.itemTitle}>{name}</h4>
                  <ItemControls
                    index={i}
                    count={pairs.length}
                    name={name}
                    minCount={2}
                    onMove={(to) => set({ pairs: moveItem(pairs, i, to) })}
                    onRemove={() => set({ pairs: removeItem(pairs, i) })}
                  />
                </div>
                <div className={styles.pair}>
                  <div className={styles.section}>
                    <ContentFields
                      label={`Links ${i + 1}`}
                      value={p.left}
                      onChange={(left) => set({ pairs: replaceItem(pairs, i, { ...p, left }) })}
                    />
                  </div>
                  <div className={styles.section}>
                    <ContentFields
                      label={`Rechts ${i + 1}`}
                      value={p.right}
                      onChange={(right) => set({ pairs: replaceItem(pairs, i, { ...p, right }) })}
                    />
                  </div>
                </div>
              </li>
            )
          })}
        </ol>
        <AddButton
          disabled={pairs.length >= MAX}
          onClick={() => set({ pairs: [...pairs, { left: { text: '' }, right: { text: '' } }] })}
        >
          Paar
        </AddButton>
      </FormSection>
    </>
  )
}
