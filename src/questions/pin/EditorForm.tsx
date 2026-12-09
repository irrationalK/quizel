import { useRef, useState, type PointerEvent } from 'react'
import type { Media } from '../../core/types'
import { Input, Segmented, Toggle } from '../../ui'
import styles from '../shared/editor/Editor.module.css'
import { FormSection, ItemControls, NumberInput } from '../shared/editor/fields'
import { GraphFields } from '../shared/editor/GraphFields'
import { DEFAULT_GRAPH } from '../shared/editor/graphDefaults'
import { ImageFields } from '../shared/editor/ImageFields'
import { moveItem, removeItem, replaceItem } from '../shared/editor/list'
import type { EditorFormProps } from '../types'
import { at } from './distribution'
import pin from './Pin.module.css'
import { PinBoard } from './PinBoard'
import { PinTargets } from './PinTargets'
import { pinGrid, retarget, snapTo } from './editorMath'
import { fromUnit, toUnit, type PinQuestion, type PinTarget } from './schema'

const MAX_TARGETS = 10
/** Bis zu diesem Abstand (Bildschirmpunkte) trifft ein Klick ein vorhandenes Ziel */
const HIT_RADIUS = 18

function boardReady(board: Media): boolean {
  if (board.kind === 'image') return board.src !== ''
  const [x0, x1, y0, y1] = board.viewport
  return x0 < x1 && y0 < y1
}

/** Ziele per Klick setzen und per Ziehen verschieben */
function TargetBoard({
  board,
  targets,
  selected,
  onSelect,
  onChange,
}: {
  board: Media
  targets: PinTarget[]
  selected: number | null
  onSelect(i: number | null): void
  onChange(targets: PinTarget[], select?: number): void
}) {
  const layer = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<{ index: number; pointerId: number } | null>(null)
  const grid = pinGrid(board)

  function unit(e: PointerEvent): [number, number] {
    const r = layer.current!.getBoundingClientRect()
    return [
      Math.min(1, Math.max(0, (e.clientX - r.left) / (r.width || 1))),
      Math.min(1, Math.max(0, (e.clientY - r.top) / (r.height || 1))),
    ]
  }

  function place(u: number, v: number) {
    const p = fromUnit(board, u, v)
    return { x: snapTo(p.x, grid.x), y: snapTo(p.y, grid.y) }
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    const r = layer.current!.getBoundingClientRect()
    const [u, v] = unit(e)
    let hit = -1
    let best = HIT_RADIUS
    targets.forEach((t, i) => {
      const [tu, tv] = toUnit(board, t.x, t.y)
      const d = Math.hypot((tu - u) * r.width, (tv - v) * r.height)
      if (d <= best) {
        best = d
        hit = i
      }
    })
    if (hit < 0) {
      if (targets.length >= MAX_TARGETS) return
      hit = targets.length
      onChange([...targets, { ...place(u, v), dx: grid.dx, dy: grid.dy }], hit)
    } else onSelect(hit)
    layer.current?.setPointerCapture?.(e.pointerId)
    setDrag({ index: hit, pointerId: e.pointerId })
  }

  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    if (!drag || e.pointerId !== drag.pointerId) return
    const [u, v] = unit(e)
    const t = targets[drag.index]
    if (t) onChange(replaceItem(targets, drag.index, { ...t, ...place(u, v) }))
  }

  return (
    <div className={pin.editorBoard}>
      <PinBoard board={board} variant="device">
        <div
          ref={layer}
          className={[pin.layer, pin.interactive].join(' ')}
          role="application"
          aria-label="Brett: Klicken setzt ein Ziel, Ziehen verschiebt es"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={() => setDrag(null)}
          onPointerCancel={() => setDrag(null)}
        >
          <PinTargets board={board} targets={targets} selected={selected ?? undefined} />
          {targets.map((t, i) => {
            const [u, v] = toUnit(board, t.x, t.y)
            return (
              <span
                key={i}
                className={[pin.centerMark, selected === i && pin.centerSelected]
                  .filter(Boolean)
                  .join(' ')}
                style={at(u, v)}
              >
                {i + 1}
              </span>
            )
          })}
        </div>
      </PinBoard>
    </div>
  )
}

export function PinEditorForm({ question: q, onChange }: EditorFormProps<PinQuestion>) {
  const [selected, setSelected] = useState<number | null>(null)
  const board = q.board
  const targets = q.targets ?? []
  const set = (patch: Partial<PinQuestion>) => onChange({ ...q, ...patch })

  function setTargets(next: PinTarget[], select?: number) {
    set({ targets: next, maxPins: Math.max(q.maxPins ?? 1, next.length) })
    if (select !== undefined) setSelected(select)
  }

  function setKind(kind: Media['kind']) {
    if (kind === board.kind) return
    const next: Media =
      kind === 'graph' ? structuredClone(DEFAULT_GRAPH) : { kind: 'image', src: '', alt: '' }
    // Ziele an der gleichen relativen Stelle behalten
    set({ board: next, targets: targets.map((t) => retarget(board, next, t)) })
  }

  return (
    <>
      <FormSection title="Brett">
        <Segmented
          label="Worauf wird gepinnt?"
          value={board.kind}
          options={[
            { value: 'graph', label: 'Graph' },
            { value: 'image', label: 'Bild' },
          ]}
          onChange={setKind}
        />
        {board.kind === 'graph' ? (
          <GraphFields value={board} name="Brett" onChange={(b) => set({ board: b })} />
        ) : (
          <ImageFields value={board} onChange={(b) => set({ board: b })} />
        )}
      </FormSection>

      <FormSection
        title="Ziele"
        hint="Klicke auf das Brett, um ein Ziel zu setzen; ziehe es, um es zu verschieben. Die Ellipse ist der Bereich, der als Treffer zählt."
      >
        {boardReady(board) ? (
          <TargetBoard
            board={board}
            targets={targets}
            selected={selected}
            onSelect={setSelected}
            onChange={setTargets}
          />
        ) : (
          <p className={styles.hint}>
            {board.kind === 'image'
              ? 'Erst eine Bildadresse eintragen.'
              : 'Erst einen gültigen Ausschnitt eintragen.'}
          </p>
        )}
        <ol className={styles.list}>
          {targets.map((t, i) => {
            const name = `Ziel ${i + 1}`
            const setT = (patch: Partial<PinTarget>) =>
              setTargets(replaceItem(targets, i, { ...t, ...patch }))
            return (
              <li
                key={i}
                className={styles.item}
                data-selected={selected === i || undefined}
                onFocus={() => setSelected(i)}
              >
                <div className={styles.itemHead}>
                  <h4 className={styles.itemTitle}>{name}</h4>
                  <ItemControls
                    index={i}
                    count={targets.length}
                    name={name}
                    minCount={1}
                    onMove={(to) => {
                      setTargets(moveItem(targets, i, to))
                      setSelected(to)
                    }}
                    onRemove={() => {
                      setTargets(removeItem(targets, i))
                      setSelected(null)
                    }}
                  />
                </div>
                <div className={styles.row}>
                  <NumberInput label="x" value={t.x} onChange={(x) => setT({ x })} />
                  <NumberInput label="y" value={t.y} onChange={(y) => setT({ y })} />
                  <NumberInput
                    label="Toleranz x (±)"
                    min={0}
                    value={t.dx}
                    onChange={(dx) => setT({ dx })}
                  />
                  <NumberInput
                    label="Toleranz y (±)"
                    min={0}
                    value={t.dy}
                    onChange={(dy) => setT({ dy })}
                  />
                </div>
                <Input
                  label="Beschriftung bei der Auflösung (optional)"
                  value={t.label ?? ''}
                  onChange={(e) => setT({ label: e.target.value || undefined })}
                />
              </li>
            )
          })}
        </ol>
        {board.kind === 'image' && (
          <p className={styles.hint}>
            Bei Bildern: x und y relativ zur Bildgröße (0 bis 1, y von oben).
          </p>
        )}
      </FormSection>

      <NumberInput
        label="Wie viele Punkte dürfen SuS setzen?"
        hint={`mindestens so viele wie Ziele (${targets.length}); mehr Punkte erlauben auch falsche Versuche`}
        integer
        min={1}
        max={10}
        value={q.maxPins ?? 1}
        onChange={(maxPins) => set({ maxPins })}
      />
      <Toggle
        label="Anzahl der gesuchten Punkte verraten"
        hint="Hinweis am Handy, z. B. „Setze 3 Punkte“."
        checked={!!q.showPinCount}
        onChange={(showPinCount) => set({ showPinCount: showPinCount || undefined })}
      />
    </>
  )
}
