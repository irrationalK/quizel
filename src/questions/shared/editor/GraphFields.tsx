/** Eingabe eines Graphen (CLAUDE.md 7.2): Ausschnitt, Terme, Punkte, Strecken, Vielecke. */
import type { GraphSpec } from '../../../core/types'
import { Graph } from '../../../math/Graph'
import { termError } from '../../../math/terms'
import { Input, Toggle } from '../../../ui'
import styles from './Editor.module.css'
import { AddButton, ItemControls, NumberInput } from './fields'
import { PolygonFields, SegmentFields } from './GeometryFields'
import { moveItem, removeItem, replaceItem } from './list'

const MAX_FUNCTIONS = 6
const MAX_POINTS = 20

type Props = {
  value: GraphSpec
  onChange(next: GraphSpec): void
  /** zusätzliche Variablen in Termen (z. B. Parameter des Schiebereglers) */
  variables?: readonly string[]
  /** kleine Vorschau des Graphen anzeigen */
  preview?: boolean
  /** Bezeichnung für Bildschirmleser, z. B. „Graph links 2“ */
  name?: string
}

export function GraphFields({
  value,
  onChange,
  variables = ['x'],
  preview,
  name = 'Graph',
}: Props) {
  const set = (patch: Partial<GraphSpec>) => onChange({ ...value, ...patch })
  const [x0, x1, y0, y1] = value.viewport
  const setViewport = (i: number, n: number) => {
    const next = [...value.viewport] as GraphSpec['viewport']
    next[i] = n
    set({ viewport: next })
  }
  const viewportError =
    x0 >= x1 || y0 >= y1 ? 'Der Ausschnitt braucht x von < x bis und y von < y bis.' : null
  const points = value.points ?? []
  const ratio = (x1 - x0) / (y1 - y0)
  const shapeHint = viewportError
    ? null
    : ratio > 2.5
      ? 'Der Graph wird sehr breit und flach (gleicher Maßstab in x und y). Vergrößere den y-Bereich, wenn er höher sein soll.'
      : ratio < 0.4
        ? 'Der Graph wird sehr hoch und schmal (gleicher Maßstab in x und y). Vergrößere den x-Bereich, wenn er breiter sein soll.'
        : null

  return (
    <div className={styles.section}>
      <div className={styles.viewport}>
        <NumberInput label="x von" value={x0} onChange={(n) => setViewport(0, n)} />
        <NumberInput label="x bis" value={x1} onChange={(n) => setViewport(1, n)} />
        <NumberInput label="y von" value={y0} onChange={(n) => setViewport(2, n)} />
        <NumberInput label="y bis" value={y1} onChange={(n) => setViewport(3, n)} />
      </div>
      {viewportError && (
        <p role="alert" className={styles.hint}>
          ✗ {viewportError}
        </p>
      )}
      {shapeHint && <p className={styles.hint}>{shapeHint}</p>}
      <div className={styles.row}>
        <Toggle
          label="Achsen zeigen"
          checked={value.axes !== false}
          onChange={(axes) => set({ axes: axes ? undefined : false })}
        />
        <Toggle
          label="Gitter"
          checked={value.grid !== false}
          onChange={(grid) => set({ grid: grid ? undefined : false })}
        />
      </div>

      <ul className={styles.list} aria-label={`Funktionen – ${name}`}>
        {value.functions.map((f, i) => {
          const fname = `Funktion ${i + 1}`
          return (
            <li key={i} className={styles.item}>
              <div className={styles.itemHead}>
                <Input
                  label={`Term ${i + 1}`}
                  hint={i === 0 ? `Schreibweise wie x^3 - 2*x oder sqrt(x)` : undefined}
                  value={f.term}
                  error={termError(f.term, variables) ?? undefined}
                  onChange={(e) =>
                    set({
                      functions: replaceItem(value.functions, i, { ...f, term: e.target.value }),
                    })
                  }
                />
                <ItemControls
                  index={i}
                  count={value.functions.length}
                  name={fname}
                  onMove={(to) => set({ functions: moveItem(value.functions, i, to) })}
                  onRemove={() => set({ functions: removeItem(value.functions, i) })}
                />
              </div>
              <Input
                label="Beschriftung (optional)"
                value={f.label ?? ''}
                onChange={(e) =>
                  set({
                    functions: replaceItem(value.functions, i, {
                      ...f,
                      label: e.target.value || undefined,
                    }),
                  })
                }
              />
            </li>
          )
        })}
      </ul>
      <AddButton
        disabled={value.functions.length >= MAX_FUNCTIONS}
        onClick={() => set({ functions: [...value.functions, { term: '' }] })}
      >
        Funktion
      </AddButton>

      {points.length > 0 && (
        <ul className={styles.list} aria-label={`Punkte – ${name}`}>
          {points.map((p, i) => (
            <li key={i} className={styles.item}>
              <div className={styles.itemHead}>
                <div className={styles.row}>
                  <NumberInput
                    label="x"
                    value={p.x}
                    onChange={(x) => set({ points: replaceItem(points, i, { ...p, x }) })}
                  />
                  <NumberInput
                    label="y"
                    value={p.y}
                    onChange={(y) => set({ points: replaceItem(points, i, { ...p, y }) })}
                  />
                  <Input
                    label="Name"
                    value={p.label ?? ''}
                    onChange={(e) =>
                      set({
                        points: replaceItem(points, i, {
                          ...p,
                          label: e.target.value || undefined,
                        }),
                      })
                    }
                  />
                </div>
                <ItemControls
                  index={i}
                  count={points.length}
                  name={`Punkt ${i + 1}`}
                  onMove={(to) => set({ points: moveItem(points, i, to) })}
                  onRemove={() => {
                    const next = removeItem(points, i)
                    set({ points: next.length ? next : undefined })
                  }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <AddButton
        disabled={points.length >= MAX_POINTS}
        onClick={() => set({ points: [...points, { x: 0, y: 0 }] })}
      >
        Punkt
      </AddButton>

      <SegmentFields value={value} set={set} name={name} />
      <PolygonFields value={value} set={set} name={name} />

      {preview && !viewportError && (
        <div className={styles.graphPreview}>
          <Graph spec={value} />
        </div>
      )}
    </div>
  )
}
