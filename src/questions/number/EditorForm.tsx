import { useState } from 'react'
import { formatValue, parseValue, type NumberValue } from '../../core/parseNumber'
import { Input, Segmented, Toggle } from '../../ui'
import styles from '../shared/editor/Editor.module.css'
import { AddButton, FormSection, ItemControls, OptionalNumberInput } from '../shared/editor/fields'
import { moveItem, removeItem, replaceItem } from '../shared/editor/list'
import type { EditorFormProps } from '../types'
import type { NumberField, NumberQuestion } from './schema'

const MAX = 6

const emptyValue = (kind: NumberField['kind']): NumberValue => (kind === 'point' ? [0, 0] : 0)
const same = (a: NumberValue | undefined, b: NumberValue | undefined) =>
  JSON.stringify(a) === JSON.stringify(b)

/** Lösung eines Felds: Zahl (auch Bruch) bzw. Punkt wie (2|0) */
function ValueInput({
  label,
  kind,
  value,
  onChange,
}: {
  label: string
  kind: NumberField['kind']
  value: NumberValue | undefined
  onChange(v: NumberValue): void
}) {
  const show = (v: NumberValue | undefined) => (v === undefined ? '' : formatValue(v))
  const [state, setState] = useState({ text: show(value), value })
  let text = state.text
  if (!same(state.value, value)) {
    const typed = parseValue(state.text, kind) ?? undefined
    text = same(typed, value) ? state.text : show(value)
    setState({ text, value })
  }
  const parsed = parseValue(text, kind)
  return (
    <Input
      label={label}
      hideLabel
      placeholder={kind === 'point' ? '(2|0)' : undefined}
      value={text}
      error={
        parsed === null
          ? kind === 'point'
            ? 'Kein gültiger Punkt.'
            : 'Keine gültige Zahl.'
          : undefined
      }
      onChange={(e) => {
        const v = parseValue(e.target.value, kind)
        setState({ text: e.target.value, value: v ?? value })
        if (v !== null) onChange(v)
      }}
    />
  )
}

export function NumberEditorForm({ question: q, onChange }: EditorFormProps<NumberQuestion>) {
  const fields = q.fields ?? []
  const solution = q.solution ?? []
  const none = solution.length === 0 && !!q.allowNone
  const set = (patch: Partial<NumberQuestion>) => onChange({ ...q, ...patch })

  function setField(i: number, field: NumberField) {
    const patch: Partial<NumberQuestion> = { fields: replaceItem(fields, i, field) }
    if (!none && field.kind !== fields[i].kind) {
      patch.solution = replaceItem(solution, i, emptyValue(field.kind))
    }
    set(patch)
  }

  function setNone(n: boolean) {
    set({ solution: n ? [] : fields.map((f) => emptyValue(f.kind)) })
  }

  return (
    <>
      <FormSection
        title="Felder und Lösungen"
        hint="Zahlen auch als −0,5 oder 3/4, Punkte wie (2|0). So dürfen es auch die SuS eingeben."
      >
        <div className={styles.fieldTable}>
          <div className={styles.fieldHead} aria-hidden="true">
            <span>Name</span>
            <span>Art</span>
            <span>{none ? '' : 'Lösung'}</span>
          </div>
          <ol className={styles.fieldList}>
            {fields.map((f, i) => {
              const name = `Feld ${i + 1}`
              return (
                <li key={i} className={styles.fieldRow}>
                  <Input
                    label={`Bezeichnung ${name}`}
                    hideLabel
                    placeholder="x₁"
                    value={f.label}
                    onChange={(e) => setField(i, { ...f, label: e.target.value })}
                  />
                  <Segmented
                    label={`Art ${name}`}
                    compact
                    value={f.kind ?? 'number'}
                    options={[
                      { value: 'number', label: 'Zahl' },
                      { value: 'point', label: 'Punkt' },
                    ]}
                    onChange={(kind) => setField(i, { ...f, kind })}
                  />
                  <div className={styles.fieldValue}>
                    {!none && (
                      <ValueInput
                        label={`Lösung ${f.label.replace(/\$/g, '') || name}`}
                        kind={f.kind ?? 'number'}
                        value={solution[i]}
                        onChange={(v) => set({ solution: replaceItem(solution, i, v) })}
                      />
                    )}
                  </div>
                  <ItemControls
                    index={i}
                    count={fields.length}
                    name={name}
                    minCount={1}
                    onMove={(to) =>
                      set({
                        fields: moveItem(fields, i, to),
                        solution: none ? solution : moveItem(solution, i, to),
                      })
                    }
                    onRemove={() =>
                      set({
                        fields: removeItem(fields, i),
                        solution: none ? solution : removeItem(solution, i),
                      })
                    }
                  />
                </li>
              )
            })}
          </ol>
        </div>
        <AddButton
          disabled={fields.length >= MAX}
          onClick={() =>
            set({
              fields: [...fields, { label: `x${fields.length + 1}`, kind: 'number' }],
              solution: none ? solution : [...solution, 0],
            })
          }
        >
          Feld
        </AddButton>
      </FormSection>

      <OptionalNumberInput
        label="Toleranz"
        hint="Erlaubte Abweichung, leer = 0,01"
        placeholder="0,01"
        min={0}
        max={1000}
        value={q.tolerance}
        onChange={(tolerance) => set({ tolerance })}
      />
      <Toggle
        label="Reihenfolge egal"
        hint="z. B. bei Nullstellen: x₁ und x₂ dürfen vertauscht sein."
        checked={!!q.unordered}
        onChange={(unordered) => set({ unordered: unordered || undefined })}
      />
      <Toggle
        label="Knopf „keine Lösung“ anbieten"
        hint="z. B. wenn die Diskriminante negativ sein könnte."
        checked={!!q.allowNone}
        onChange={(allowNone) =>
          set({
            allowNone: allowNone || undefined,
            ...(!allowNone && solution.length === 0
              ? { solution: fields.map((f) => emptyValue(f.kind)) }
              : {}),
          })
        }
      />
      {q.allowNone && (
        <Segmented
          label="Richtig ist …"
          value={none ? 'none' : 'values'}
          options={[
            { value: 'values', label: 'die eingetragenen Werte' },
            { value: 'none', label: '„keine Lösung“' },
          ]}
          onChange={(v) => setNone(v === 'none')}
        />
      )}
    </>
  )
}
