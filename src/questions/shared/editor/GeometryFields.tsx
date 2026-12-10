/** Strecken und Vielecke eines Graphen (CLAUDE.md 7.2): Koordinaten eintippen. */
import type { GraphCoord, GraphPolygon, GraphSegment, GraphSpec } from '../../../core/types'
import { Input, Toggle } from '../../../ui'
import styles from './Editor.module.css'
import { AddButton, ItemControls, NumberInput } from './fields'
import { moveItem, removeItem, replaceItem } from './list'

export const MAX_SEGMENTS = 40
export const MAX_POLYGONS = 10
export const MAX_CORNERS = 20

type Props = {
  value: GraphSpec
  set(patch: Partial<GraphSpec>): void
  name: string
}

function CoordInputs({
  label,
  value,
  onChange,
}: {
  label: string
  value: GraphCoord
  onChange(next: GraphCoord): void
}) {
  return (
    <>
      <NumberInput
        label={`${label} x`}
        value={value[0]}
        onChange={(x) => onChange([x, value[1]])}
      />
      <NumberInput
        label={`${label} y`}
        value={value[1]}
        onChange={(y) => onChange([value[0], y])}
      />
    </>
  )
}

export function SegmentFields({ value, set, name }: Props) {
  const segments = value.segments ?? []
  const update = (next: GraphSegment[]) => set({ segments: next.length ? next : undefined })
  return (
    <>
      {segments.length > 0 && (
        <ul className={styles.list} aria-label={`Strecken – ${name}`}>
          {segments.map((s, i) => {
            const change = (patch: Partial<GraphSegment>) =>
              update(replaceItem(segments, i, { ...s, ...patch }))
            return (
              <li key={i} className={styles.item}>
                <div className={styles.itemHead}>
                  <div className={styles.row}>
                    <CoordInputs label="von" value={s.from} onChange={(from) => change({ from })} />
                    <CoordInputs label="bis" value={s.to} onChange={(to) => change({ to })} />
                  </div>
                  <ItemControls
                    index={i}
                    count={segments.length}
                    name={`Strecke ${i + 1}`}
                    onMove={(to) => update(moveItem(segments, i, to))}
                    onRemove={() => update(removeItem(segments, i))}
                  />
                </div>
                <div className={styles.row}>
                  <Input
                    label="Name (optional)"
                    value={s.label ?? ''}
                    onChange={(e) => change({ label: e.target.value || undefined })}
                  />
                  <Toggle
                    label="gestrichelt"
                    checked={s.dashed === true}
                    onChange={(dashed) => change({ dashed: dashed || undefined })}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <AddButton
        disabled={segments.length >= MAX_SEGMENTS}
        onClick={() => update([...segments, { from: [0, 0], to: [2, 0] }])}
      >
        Strecke
      </AddButton>
    </>
  )
}

export function PolygonFields({ value, set, name }: Props) {
  const polygons = value.polygons ?? []
  const update = (next: GraphPolygon[]) => set({ polygons: next.length ? next : undefined })
  return (
    <>
      {polygons.length > 0 && (
        <ul className={styles.list} aria-label={`Vielecke – ${name}`}>
          {polygons.map((p, i) => {
            const pname = `Vieleck ${i + 1}`
            const change = (patch: Partial<GraphPolygon>) =>
              update(replaceItem(polygons, i, { ...p, ...patch }))
            return (
              <li key={i} className={styles.item}>
                <div className={styles.itemHead}>
                  <Input
                    label={`Name von ${pname} (optional)`}
                    value={p.label ?? ''}
                    onChange={(e) => change({ label: e.target.value || undefined })}
                  />
                  <ItemControls
                    index={i}
                    count={polygons.length}
                    name={pname}
                    onMove={(to) => update(moveItem(polygons, i, to))}
                    onRemove={() => update(removeItem(polygons, i))}
                  />
                </div>
                <Toggle
                  label="Fläche färben"
                  checked={p.fill === true}
                  onChange={(fill) => change({ fill: fill || undefined })}
                />
                <ol className={styles.list} aria-label={`Ecken – ${pname}`}>
                  {p.points.map((c, j) => (
                    <li key={j} className={styles.itemHead}>
                      <div className={styles.row}>
                        <CoordInputs
                          label={`Ecke ${j + 1}`}
                          value={c}
                          onChange={(next) => change({ points: replaceItem(p.points, j, next) })}
                        />
                      </div>
                      <ItemControls
                        index={j}
                        count={p.points.length}
                        minCount={3}
                        name={`Ecke ${j + 1} von ${pname}`}
                        onMove={(to) => change({ points: moveItem(p.points, j, to) })}
                        onRemove={() => change({ points: removeItem(p.points, j) })}
                      />
                    </li>
                  ))}
                </ol>
                <AddButton
                  disabled={p.points.length >= MAX_CORNERS}
                  onClick={() => {
                    const [x, y] = p.points[p.points.length - 1] ?? [0, 0]
                    change({ points: [...p.points, [x + 1, y]] })
                  }}
                >
                  Ecke
                </AddButton>
              </li>
            )
          })}
        </ul>
      )}
      <AddButton
        disabled={polygons.length >= MAX_POLYGONS}
        onClick={() =>
          update([
            ...polygons,
            {
              points: [
                [0, 0],
                [2, 0],
                [2, 2],
                [0, 2],
              ],
            },
          ])
        }
      >
        Vieleck
      </AddButton>
    </>
  )
}
