/** Inhalt (CLAUDE.md 7.2): Text und/oder Graph – für Zuordnen und Kategorien. */
import type { Content } from '../../../core/types'
import { Input, Toggle } from '../../../ui'
import { GraphFields } from './GraphFields'
import { DEFAULT_GRAPH } from './graphDefaults'

export function ContentFields({
  label,
  value,
  onChange,
}: {
  /** z. B. „Links 2“ */
  label: string
  value: Content
  onChange(next: Content): void
}) {
  return (
    <>
      <Input
        label={label}
        hint={value.graph ? 'Text optional (z. B. Name des Graphen)' : undefined}
        value={value.text ?? ''}
        onChange={(e) => onChange({ ...value, text: e.target.value || undefined })}
      />
      <Toggle
        label="mit Graph"
        checked={!!value.graph}
        onChange={(on) =>
          onChange({ ...value, graph: on ? structuredClone(DEFAULT_GRAPH) : undefined })
        }
      />
      {value.graph && (
        <GraphFields
          value={value.graph}
          name={label}
          preview
          onChange={(graph) => onChange({ ...value, graph })}
        />
      )}
    </>
  )
}
