import { useId } from 'react'
import { answerStyle, Input, Segmented, Toggle } from '../../ui'
import styles from '../shared/editor/Editor.module.css'
import { AddButton, CorrectMark, FormSection, ItemControls } from '../shared/editor/fields'
import { moveItem, removeItem, replaceItem } from '../shared/editor/list'
import { nextId } from '../shared/editor/ids'
import type { EditorFormProps } from '../types'
import type { McQuestion } from './schema'

const MAX = 6

export function McEditorForm({ question: q, onChange }: EditorFormProps<McQuestion>) {
  const group = useId()
  const options = q.options ?? []
  const set = (patch: Partial<McQuestion>) => onChange({ ...q, ...patch })
  const setOption = (i: number, patch: Partial<McQuestion['options'][number]>) =>
    set({ options: replaceItem(options, i, { ...options[i], ...patch }) })

  function setCorrect(i: number, correct: boolean) {
    if (q.multi) return setOption(i, { correct })
    // Einzelwahl: genau eine richtige Antwort
    set({ options: options.map((o, j) => ({ ...o, correct: j === i })) })
  }

  function setMulti(multi: boolean) {
    if (multi) return set({ multi })
    // zurück zur Einzelwahl: nur die erste richtige Antwort behalten
    const first = Math.max(
      0,
      options.findIndex((o) => o.correct),
    )
    set({
      multi,
      partial: undefined,
      options: options.map((o, j) => ({ ...o, correct: j === first })),
    })
  }

  return (
    <>
      <Segmented
        label="Auswahl"
        value={q.multi ? 'multi' : 'single'}
        options={[
          { value: 'single', label: 'Eine richtige Antwort' },
          { value: 'multi', label: 'Mehrere richtige Antworten' },
        ]}
        onChange={(v) => setMulti(v === 'multi')}
      />
      {q.multi && (
        <Toggle
          label="Teilpunkte"
          hint="(richtig gewählte − falsch gewählte) / Anzahl richtige. Sonst alles oder nichts."
          checked={!!q.partial}
          onChange={(partial) => set({ partial: partial || undefined })}
        />
      )}
      <FormSection
        title="Antworten"
        hint="Formeln mit $…$. Die Rückmeldung sehen SuS, die diese falsche Antwort gewählt haben – ideal für typische Fehler."
      >
        <ol className={styles.list}>
          {options.map((o, i) => {
            const name = `Antwort ${answerStyle(i).letter}`
            return (
              <li key={o.id} className={styles.item}>
                <div className={styles.itemHead}>
                  <Input
                    label={name}
                    value={o.text}
                    onChange={(e) => setOption(i, { text: e.target.value })}
                  />
                  <CorrectMark
                    radio={!q.multi}
                    name={group}
                    checked={o.correct}
                    label={`${name} ist richtig`}
                    onChange={(c) => setCorrect(i, c)}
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
                {!o.correct && (
                  <Input
                    label="Rückmeldung, wenn gewählt (optional)"
                    value={o.feedback ?? ''}
                    onChange={(e) => setOption(i, { feedback: e.target.value || undefined })}
                  />
                )}
              </li>
            )
          })}
        </ol>
        <AddButton
          disabled={options.length >= MAX}
          onClick={() =>
            set({ options: [...options, { id: nextId(options), text: '', correct: false }] })
          }
        >
          Antwort
        </AddButton>
      </FormSection>
    </>
  )
}
