import { Input, Toggle } from '../../ui'
import styles from '../shared/editor/Editor.module.css'
import { FormSection, NumberInput } from '../shared/editor/fields'
import { GraphFields } from '../shared/editor/GraphFields'
import type { EditorFormProps } from '../types'
import type { SliderQuestion } from './schema'

type LiveGraph = NonNullable<SliderQuestion['liveGraph']>

const DEFAULT_LIVE: LiveGraph = {
  kind: 'graph',
  parameter: 'a',
  viewport: [-5, 5, -5, 5],
  functions: [{ term: 'a*x^2' }],
}

export function SliderEditorForm({ question: q, onChange }: EditorFormProps<SliderQuestion>) {
  const set = (patch: Partial<SliderQuestion>) => onChange({ ...q, ...patch })
  const live = q.liveGraph
  return (
    <>
      <FormSection title="Regler">
        <div className={styles.row}>
          <NumberInput label="von" value={q.min} onChange={(min) => set({ min })} />
          <NumberInput label="bis" value={q.max} onChange={(max) => set({ max })} />
          <NumberInput
            label="Schrittweite"
            min={0}
            value={q.step}
            onChange={(step) => set({ step })}
          />
        </div>
      </FormSection>
      <FormSection title="Lösung">
        <div className={styles.row}>
          <NumberInput
            label="richtiger Wert"
            value={q.solution}
            onChange={(solution) => set({ solution })}
          />
          <NumberInput
            label="Toleranz (±)"
            min={0}
            value={q.tolerance}
            onChange={(tolerance) => set({ tolerance })}
          />
        </div>
        <Toggle
          label="Teilpunkte"
          hint="Außerhalb der Toleranz linear weniger Punkte, 0 ab doppelter Toleranz."
          checked={!!q.partial}
          onChange={(partial) => set({ partial: partial || undefined })}
        />
      </FormSection>
      <Toggle
        label="Live-Graph am Handy"
        hint="Der Graph ändert sich beim Schieben. Der Term enthält den Parameter."
        checked={!!live}
        onChange={(on) => set({ liveGraph: on ? structuredClone(DEFAULT_LIVE) : undefined })}
      />
      {live && (
        <FormSection
          title="Live-Graph"
          hint="Zielpunkte (z. B. P(2|4)) als Punkte eintragen – sie bleiben fest."
        >
          <Input
            label="Parameter"
            hint="ein Buchstabe außer x und e"
            maxLength={1}
            value={live.parameter}
            onChange={(e) => set({ liveGraph: { ...live, parameter: e.target.value.trim() } })}
          />
          <GraphFields
            value={live}
            variables={['x', live.parameter]}
            name="Live-Graph"
            onChange={(g) => set({ liveGraph: { ...g, parameter: live.parameter } })}
          />
        </FormSection>
      )}
    </>
  )
}
